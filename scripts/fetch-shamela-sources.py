#!/usr/bin/env python3
"""
Download and index authoritative Ulum al-Hadith texts from Shamela (shamela.ws)
into local `sources/shamela/` (gitignored) for verbatim verification and citation.
Matches the documentation methodology of `العقيدة/sources/shamela/`.
"""

import html as html_mod
from html.parser import HTMLParser
import json
import os
import re
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SOURCES_DIR = os.path.join(BASE_DIR, 'sources', 'shamela')
HEADERS = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}

# Core books to download locally for verbatim text extraction & verification
DOWNLOAD_PLAN = [
    {'id': 616,   'level': '01-mustalah',   'slug': 'نخبة-الفكر-ابن-حجر',            'max_pages': 100},
    {'id': 37456, 'level': '01-mustalah',   'slug': 'نزهة-النظر-ابن-حجر',            'max_pages': 250},
    {'id': 22870, 'level': '01-mustalah',   'slug': 'مقدمة-ابن-الصلاح',              'max_pages': 450},
    {'id': 21571, 'level': '01-mustalah',   'slug': 'الباعث-الحثيث-أحمد-شاكر',       'max_pages': 100},
    {'id': 8609,  'level': '02-jarh-tadil', 'slug': 'مقدمة-تقريب-التهذيب-ابن-حجر',   'max_pages': 30},
    {'id': 9552,  'level': '03-ilal',       'slug': 'شرح-علل-الترمذي-ابن-رجب',       'max_pages': 300},
    {'id': 31304, 'level': '04-sharh-fiqh', 'slug': 'بهجة-قلوب-الأبرار-السعدي',      'max_pages': 250},
]

# Additional catalog books to fetch bibliographic metadata for docs/sources.md
CATALOG_META_ONLY = [
    {'id': 9329,  'level': '01-mustalah',   'slug': 'تدريب-الراوي-السيوطي'},
    {'id': 2170,  'level': '02-jarh-tadil', 'slug': 'الجرح-والتعديل-ابن-أبي-حاتم'},
    {'id': 1692,  'level': '02-jarh-tadil', 'slug': 'ميزان-الاعتدال-الذهبي'},
    {'id': 3722,  'level': '02-jarh-tadil', 'slug': 'تهذيب-الكمال-المزي'},
    {'id': 1293,  'level': '02-jarh-tadil', 'slug': 'تهذيب-التهذيب-ابن-حجر'},
    {'id': 2331,  'level': '03-ilal',       'slug': 'العلل-ومعرفة-الرجال-أحمد'},
    {'id': 1673,  'level': '04-sharh-fiqh', 'slug': 'فتح-الباري-ابن-حجر'},
    {'id': 1711,  'level': '04-sharh-fiqh', 'slug': 'شرح-النووي-على-مسلم'},
]


def fetch_url(url):
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=20) as resp:
        return resp.read().decode('utf-8', errors='replace')


def strip_html(fragment):
    fragment = re.sub(r'<br\s*/?>', '\n', fragment, flags=re.I)
    fragment = re.sub(r'</p\s*>', '\n', fragment, flags=re.I)
    fragment = re.sub(r'<[^>]+>', '', fragment)
    text = html_mod.unescape(fragment)
    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]
    return '\n'.join(lines)


class NassExtractor(HTMLParser):
    def __init__(self):
        super().__init__()
        self.in_nass = False
        self.nass_depth = 0
        self.skip_depth = 0
        self.page_num = None
        self.parts = []

    def handle_starttag(self, tag, attrs):
        attr_map = dict(attrs)
        cls = attr_map.get('class', '')
        if not self.in_nass and tag == 'div' and 'nass' in cls.split():
            self.in_nass = True
            self.nass_depth = 1
            self.page_num = attr_map.get('data-page-num')
            return
        if self.in_nass:
            if tag == 'div':
                self.nass_depth += 1
            if self.skip_depth > 0:
                self.skip_depth += 1
                return
            if tag == 'a' and 'btn_tag' in cls:
                self.skip_depth = 1
                return
            if tag in ('br', 'p', 'hr', 'li'):
                self.parts.append('\n')

    def handle_endtag(self, tag):
        if not self.in_nass:
            return
        if self.skip_depth > 0:
            self.skip_depth -= 1
            return
        if tag == 'div':
            self.nass_depth -= 1
            if self.nass_depth <= 0:
                self.in_nass = False
        elif tag in ('p', 'li'):
            self.parts.append('\n')

    def handle_data(self, data):
        if self.in_nass and self.skip_depth == 0:
            self.parts.append(data)

    def get_text(self):
        raw = ''.join(self.parts)
        lines = [ln.strip() for ln in raw.splitlines() if ln.strip()]
        return '\n'.join(lines)


def get_book_info(book_id):
    html = fetch_url(f'https://shamela.ws/book/{book_id}')
    title_m = re.search(r'<title>(.*?)</title>', html, re.S)
    title = html_mod.unescape(title_m.group(1)).strip() if title_m else f'Book {book_id}'
    p_nums = [int(p) for p in re.findall(rf'/book/{book_id}/(\d+)', html)]
    total_pages = max(p_nums) if p_nums else 1
    parser = NassExtractor()
    parser.feed(html)
    bib = parser.get_text()[:900]
    return {'title': title, 'total_pages': total_pages, 'bib': bib}


def fetch_page(book_id, page_num):
    url = f'https://shamela.ws/book/{book_id}/{page_num}'
    try:
        html = fetch_url(url)
        parser = NassExtractor()
        parser.feed(html)
        text = parser.get_text()
        return page_num, text
    except Exception:
        return page_num, ''


def main():
    os.makedirs(SOURCES_DIR, exist_ok=True)
    manifest = []

    for item in DOWNLOAD_PLAN:
        bid = item['id']
        info = get_book_info(bid)
        pages_to_fetch = min(info['total_pages'], item['max_pages'])
        level_dir = os.path.join(SOURCES_DIR, item['level'])
        os.makedirs(level_dir, exist_ok=True)
        filename = f"{bid}-{item['slug']}.txt"
        out_path = os.path.join(level_dir, filename)

        print(f"Downloading [{bid}] {info['title']} ({pages_to_fetch}/{info['total_pages']} pages)...")
        results = {}
        with ThreadPoolExecutor(max_workers=6) as pool:
            for pnum, text in pool.map(lambda p: fetch_page(bid, p), range(1, pages_to_fetch + 1)):
                if text:
                    results[pnum] = text

        with open(out_path, 'w', encoding='utf-8') as f:
            f.write(f"# {info['title']}\n")
            f.write(f"# Shamela URL: https://shamela.ws/book/{bid}\n")
            f.write(f"# Pages downloaded: {len(results)} / {info['total_pages']}\n\n")
            for pnum in sorted(results.keys()):
                f.write(f"=== [ص {pnum}] ===\n")
                f.write(results[pnum] + "\n\n")

        manifest.append({
            'id': bid,
            'title': info['title'],
            'url': f'https://shamela.ws/book/{bid}',
            'total_pages': info['total_pages'],
            'downloaded_pages': len(results),
            'file': f"{item['level']}/{filename}",
            'level': item['level'],
            'bib': info['bib'],
        })

    for item in CATALOG_META_ONLY:
        bid = item['id']
        try:
            info = get_book_info(bid)
            manifest.append({
                'id': bid,
                'title': info['title'],
                'url': f'https://shamela.ws/book/{bid}',
                'total_pages': info['total_pages'],
                'downloaded_pages': 0,
                'file': None,
                'level': item['level'],
                'bib': info['bib'],
            })
            print(f"Indexed metadata [{bid}] {info['title']} ({info['total_pages']} pages)")
        except Exception as e:
            print(f"Meta error [{bid}]: {e}")

    manifest_path = os.path.join(SOURCES_DIR, 'manifest.json')
    with open(manifest_path, 'w', encoding='utf-8') as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)
    print(f"\nDone! Manifest saved to {manifest_path} ({len(manifest)} books).")


if __name__ == '__main__':
    main()
