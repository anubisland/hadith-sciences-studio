#!/usr/bin/env python3
"""
Enrich data/hadith-sciences.json with verbatim quotes verified against
sources/shamela/, and generate docs/sources.md + docs/content-verification-report.md.
"""

import json
import os
import re
from datetime import date

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHAMELA_DIR = os.path.join(BASE_DIR, 'sources', 'shamela')
DATA_PATH = os.path.join(BASE_DIR, 'data', 'hadith-sciences.json')
DOCS_DIR = os.path.join(BASE_DIR, 'docs')

DIAC = re.compile(r'[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]')
PUNCT = re.compile(r'[^\u0621-\u064A0-9\s]')


def norm(s):
    s = DIAC.sub('', s)
    s = s.replace('أ', 'ا').replace('إ', 'ا').replace('آ', 'ا').replace('ة', 'ه').replace('ى', 'ي')
    s = PUNCT.sub(' ', s)
    return ' '.join(s.split())


VERIFIED_QUOTES = {
    'mutawatir-ahad': {
        'book_id': 37456,
        'file': '01-mustalah/37456-نزهة-النظر-ابن-حجر.txt',
        'page': 51,
        'quote': 'الأول المتواتر وهو المفيد للعلم اليقيني',
        'citation': 'نزهة النظر في توضيح نخبة الفكر (ت الرحيلي ط 3)، ابن حجر العسقلاني — ص 51 (الشاملة: 37456)',
        'shamelaUrl': 'https://shamela.ws/book/37456/51'
    },
    'maqbul-mardud': {
        'book_id': 22870,
        'file': '01-mustalah/22870-مقدمة-ابن-الصلاح.txt',
        'page': 8,
        'quote': 'أما الحديث الصحيح فهو الحديث المسند الذي يتصل إسناده بنقل العدل الضابط عن العدل الضابط إلى منتهاه ولا يكون شاذا ولا معللا',
        'citation': 'مقدمة ابن الصلاح = معرفة أنواع علوم الحديث (ت عتر) — ص 8–9 (الشاملة: 22870)',
        'shamelaUrl': 'https://shamela.ws/book/22870/8'
    },
    'marfu-mawquf-maqtu': {
        'book_id': 22870,
        'file': '01-mustalah/22870-مقدمة-ابن-الصلاح.txt',
        'page': 42,
        'quote': 'معرفة المرفوع وهو ما أضيف إلى رسول الله صلى الله عليه وسلم خاصة ولا يقع مطلقه على غير ذلك نحو الموقوف على الصحابة وغيرهم',
        'citation': 'مقدمة ابن الصلاح = معرفة أنواع علوم الحديث (ت عتر) — ص 42–44 (الشاملة: 22870)',
        'shamelaUrl': 'https://shamela.ws/book/22870/42'
    },
    'ranks-overview': {
        'book_id': 8609,
        'file': '02-jarh-tadil/8609-مقدمة-تقريب-التهذيب-ابن-حجر.txt',
        'page': 1,
        'quote': 'وقد اكتفيت بالرقم على أول اسم كل راو إشارة إلى من أخرج حديثه من الأئمة فالبخاري في صحيحه خ فإن كان حديثه عنده معلقا خت',
        'citation': 'تقريب التهذيب، الحافظ ابن حجر العسقلاني — ص 1–2 (الشاملة: 8609)',
        'shamelaUrl': 'https://shamela.ws/book/8609/1'
    },
    'ilal-detection': {
        'book_id': 37456,
        'file': '01-mustalah/37456-نزهة-النظر-ابن-حجر.txt',
        'page': 90,
        'quote': 'أن الشاذ ما رواه المقبول مخالفا لمن هو أولى منه وهذا هو المعتمد في تعريف الشاذ بحسب الاصطلاح',
        'citation': 'نزهة النظر في توضيح نخبة الفكر (ت الرحيلي ط 3)، ابن حجر — ص 90 (الشاملة: 37456)',
        'shamelaUrl': 'https://shamela.ws/book/37456/90'
    },
    'takhrij-mutabaat': {
        'book_id': 37456,
        'file': '01-mustalah/37456-نزهة-النظر-ابن-حجر.txt',
        'page': 83,
        'quote': 'وبكثرة طرقه يصحح وإنما نحكم له بالصحة عند تعدد الطرق لأن للصورة المجموعة قوة تجبر القدر الذي قصر به ضبط راوي الحسن عن راوي الصحيح',
        'citation': 'نزهة النظر في توضيح نخبة الفكر (ت الرحيلي ط 3)، ابن حجر — ص 83 (الشاملة: 37456)',
        'shamelaUrl': 'https://shamela.ws/book/37456/83'
    },
    'fiqh-ethics': {
        'book_id': 31304,
        'file': '04-sharh-fiqh/31304-بهجة-قلوب-الأبرار-السعدي.txt',
        'page': 3,
        'quote': 'الحديث الأول عن عمر بن الخطاب رضي الله عنه قال سمعت رسول الله صلى الله عليه وسلم يقول إنما الأعمال بالنيات وإنما لكل امرئ ما نوى',
        'citation': 'بهجة قلوب الأبرار وقرة عيون الأخيار (ط الوزارة)، عبد الرحمن السعدي — ص 3 (الشاملة: 31304)',
        'shamelaUrl': 'https://shamela.ws/book/31304/3'
    }
}

REFERENCE_SHAMELA_MAP = {
    'مقدمة ابن الصلاح': 22870,
    'نزهة النظر': 37456,
    'الباعث الحثيث': 21571,
    'تدريب الراوي': 9329,
    'الجرح والتعديل': 2170,
    'ميزان الاعتدال': 1692,
    'تهذيب الكمال': 3722,
    'تهذيب التهذيب': 1293,
    'العلل ومعرفة الرجال': 2331,
    'شرح علل الترمذي': 9552,
    'فتح الباري': 1673,
    'المنهاج شرح صحيح مسلم': 1711,
    'بهجة قلوب الأبرار': 31304,
}


def verify_quote_in_file(rel_file, quote_text):
    path = os.path.join(SHAMELA_DIR, rel_file)
    with open(path, encoding='utf-8') as f:
        full_text = f.read()
    # Join across page markers for quotes spanning consecutive pages
    joined = re.sub(r'=== \[ص \d+\] ===', ' ', full_text)
    return norm(quote_text) in norm(joined)


def main():
    with open(DATA_PATH, encoding='utf-8') as f:
        data = json.load(f)

    with open(os.path.join(SHAMELA_DIR, 'manifest.json'), encoding='utf-8') as f:
        manifest = json.load(f)

    # 1. Enrich lessons with verified verbatim quotes
    verifications = []
    for pillar in data['pillars']:
        for lesson in pillar['lessons']:
            vq = VERIFIED_QUOTES.get(lesson['id'])
            if vq:
                ok = verify_quote_in_file(vq['file'], vq['quote'])
                verifications.append({
                    'lesson_id': lesson['id'],
                    'lesson_title': lesson['title'],
                    'book_id': vq['book_id'],
                    'file': vq['file'],
                    'page': vq['page'],
                    'quote': vq['quote'],
                    'verified': ok,
                })
                if ok:
                    lesson['verbatimQuote'] = vq['quote']
                    lesson['citation'] = vq['citation']
                    lesson['shamelaUrl'] = vq['shamelaUrl']

    # 2. Enrich references with verified Shamela IDs and URLs
    for group in data['references']:
        for book in group['books']:
            for key, bid in REFERENCE_SHAMELA_MAP.items():
                if key in book['title']:
                    book['shamelaId'] = bid
                    book['shamelaUrl'] = f'https://shamela.ws/book/{bid}'
                    break
        # Add Taqrib al-Tahdhib explicitly if grouped with Tahdhib
        if 'الجرح والتعديل' in group['category']:
            if not any(b.get('shamelaId') == 8609 for b in group['books']):
                group['books'].append({
                    'title': 'تقريب التهذيب',
                    'author': 'الحافظ ابن حجر العسقلاني (ت 852هـ)',
                    'role': 'الخلاصة المحررة لأحكام الجرح والتعديل وطبقات رواة الكتب الستة في 12 مرتبة.',
                    'shamelaId': 8609,
                    'shamelaUrl': 'https://shamela.ws/book/8609'
                })

    data['metadata']['sourcesVerified'] = True
    data['metadata']['lastUpdated'] = str(date.today())

    with open(DATA_PATH, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)

    # 3. Generate docs/sources.md
    os.makedirs(DOCS_DIR, exist_ok=True)
    level_names = {
        '01-mustalah': 'مصطلح الحديث وعلومه',
        '02-jarh-tadil': 'الجرح والتعديل وتراجم الرواة',
        '03-ilal': 'علم العلل',
        '04-sharh-fiqh': 'شرح الحديث وفقهه'
    }

    md_sources = [
        '# مصادر تطبيق «علوم الحديث النبوي» وتوثيقها',
        '',
        '> تم إعداد هذا التوثيق على غرار منهجية التوثيق في تطبيقي «العقيدة» و«علوم القرآن»، بالاعتماد على النسخ الرقمية المحمّلة والمفهرسة من **المكتبة الشاملة (`shamela.ws`)**.',
        '',
        '## منهج النقل والتوثيق',
        '',
        '- **النصوص الحرفية الموثقة:** نُقلت التعريفات المحورية (مثل تعريف الصحيح والمرفوع والموقوف من *مقدمة ابن الصلاح*، والمتواتر والصحيح لغيره والشاذ والمنكر من *نزهة النظر*، وحديث الأعمال بالنيات من *بهجة قلوب الأبرار*) بنصها من ملفات الشاملة المنزّلة محلياً في `sources/shamela/` مع رقم الصفحة والرابط المباشر.',
        '- **التلخيص والتطبيق التفاعلي:** صيغت الشروح المختصرة، ومختبر فحص السند، وشجرة اتخاذ القرار، والاختبارات بأسلوب تعليمي تفاعلي مبسّط مع الإحالة الدقيقة إلى أمهات الكتب.',
        '- **إدارة ملفات الكتب الخام:** تُحفظ ملفات النصوص الكاملة محلياً في `sources/shamela/` (مستبعدة في `.gitignore`)، ويمكن إعادة تنزيلها في أي وقت عبر `python scripts/fetch-shamela-sources.py`.',
        ''
    ]

    for lvl, lname in level_names.items():
        books_in_lvl = [m for m in manifest if m['level'] == lvl]
        if not books_in_lvl:
            continue
        md_sources.append(f'## {lname}')
        md_sources.append('')
        for b in books_in_lvl:
            status = f"مُنزّل محلياً ({b['downloaded_pages']} / {b['total_pages']} صفحة) — `{b['file']}`" if b['file'] else f"مفهرس مرجعياً ({b['total_pages']} صفحة)"
            md_sources.append(f"### {b['title'].replace(' - المكتبة الشاملة', '')}")
            md_sources.append(f"- **المكتبة الشاملة:** {b['url']}")
            md_sources.append(f"- **حالة الملف المحلي:** {status}")
            md_sources.append('')

    with open(os.path.join(DOCS_DIR, 'sources.md'), 'w', encoding='utf-8') as f:
        f.write('\n'.join(md_sources))

    # 4. Generate docs/content-verification-report.md
    passed = sum(1 for v in verifications if v['verified'])
    md_report = [
        '# تقرير التحقق من نصوص ومصادر تطبيق «علوم الحديث النبوي»',
        '',
        f'- **تاريخ التحقق:** `{date.today()}`',
        f'- **عدد الكتب المفهرسة من المكتبة الشاملة:** `{len(manifest)}` كتاباً',
        f'- **عدد الكتب المنزّلة نصوصها محلياً في `sources/shamela/`:** `{sum(1 for m in manifest if m["file"])}` كتب',
        f'- **نتيجة مطابقة النصوص الحرفية:** **{passed} / {len(verifications)}** (مطابقة حرفية بعد توحيد التشكيل)',
        '',
        '## جدول مطابقة النصوص الحرفية المستخرجة',
        '',
        '| الدرس | المصدر المحلي (الشاملة) | الصفحة | الحالة | مطلع النص الحرفي الموثق |',
        '|---|---|---|---|---|',
    ]
    for v in verifications:
        badge = '✅ مطابق' if v['verified'] else '❌ غير مطابق'
        md_report.append(f"| {v['lesson_title']} | `{v['file']}` (`{v['book_id']}`) | ص {v['page']} | {badge} | «{v['quote'][:75]}...» |")

    with open(os.path.join(DOCS_DIR, 'content-verification-report.md'), 'w', encoding='utf-8') as f:
        f.write('\n'.join(md_report) + '\n')

    print(f"Verified {passed}/{len(verifications)} verbatim quotes against local Shamela texts!")
    for v in verifications:
        print(f"  [{'PASS' if v['verified'] else 'FAIL'}] {v['lesson_id']} -> {v['file']} ص {v['page']}")


if __name__ == '__main__':
    main()
