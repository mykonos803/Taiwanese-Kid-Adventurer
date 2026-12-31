"""中文語音「聽寫」檢查：用 Whisper 把音檔辨識成文字，轉成拼音（不分聲調）跟原文比，回傳 0～1 的相似度。
BreezyVoice 偶爾會亂唸（家長聽到「久聞」「像如」），產生語音時用它把關，也用來全面體檢舊音檔。
需要：pip install faster-whisper pypinyin
"""
import difflib
import os
import re
import subprocess
import tempfile

from faster_whisper import WhisperModel
from pypinyin import Style, lazy_pinyin

# 一兩個字的辨識不可靠（沒有上下文），只看三個字以上的句子
MIN_HAN = 3
# 原文和辨識結果都可能有阿拉伯數字（一共4個、4月）：一律換成國字再比
DIG = str.maketrans('0123456789', '零一二三四五六七八九')


class Judge:
    def __init__(self, size=None):
        self.model = WhisperModel(size or os.environ.get('ASR_MODEL', 'small'), device='cpu', compute_type='int8')

    @staticmethod
    def han(t):
        return ''.join(re.findall(r'[\u4e00-\u9fff]', t))

    def hear(self, path):
        # 不給提示句：提示句有時會被模型當成聽到的內容（舊版檢查出現「以下為兒童故事」）
        segs, _ = self.model.transcribe(path, language='zh', beam_size=5, condition_on_previous_text=False,
                                         vad_filter=True, vad_parameters={'min_silence_duration_ms': 300})  # 跳過停頓，不會聽到一半就停
        return ''.join(s.text for s in segs).strip()

    def score(self, path, text, strict=False):
        """回傳（相似度, 聽到的文字）。
        短片段（四個字以下）單獨辨識不準：strict=True 時把同一段音檔重複三次、中間停一下再聽，
        有上下文就準很多（「兔子的」「老虎的」這種片段之前就是這樣漏掉的）；不 strict 時短片段回傳 1.0。"""
        want = self.han(text.translate(DIG))
        if strict and 1 <= len(want) <= 4:
            with tempfile.TemporaryDirectory() as d:
                rep = os.path.join(d, 'rep.wav')
                subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', path, '-filter_complex',
                                '[0:a]apad=pad_dur=0.4,asplit=3[a][b][c];[a][b][c]concat=n=3:v=0:a=1', '-ar', '16000', rep], check=True)
                heard = self.hear(rep)
            a, b = lazy_pinyin(want * 3), lazy_pinyin(self.han(heard.translate(DIG)))
            return difflib.SequenceMatcher(None, a, b).ratio(), heard
        heard = self.hear(path)
        if len(want) < MIN_HAN:
            return 1.0, heard
        h = heard.translate(DIG)
        a, b = lazy_pinyin(want), lazy_pinyin(self.han(h))
        return difflib.SequenceMatcher(None, a, b).ratio(), heard

    def tone(self, text, heard):
        """帶聲調再比一次（只當參考）：音節對但聲調不同，可能是破音字唸錯（例如「長大」唸成ㄔㄤˊ）。"""
        want = self.han(text.translate(DIG))
        if len(want) < MIN_HAN:
            return 1.0
        a = lazy_pinyin(want, style=Style.TONE3, neutral_tone_with_five=True)
        b = lazy_pinyin(self.han(heard.translate(DIG)), style=Style.TONE3, neutral_tone_with_five=True)
        return difflib.SequenceMatcher(None, a, b).ratio()
