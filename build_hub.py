#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""상위 허브(eum-studio.github.io) 통합 빌드.

- sitemap.xml : 루트 1 + /Prize/sitemap.xml + /Blog/sitemap.xml 의 URL 을 합쳐 만든다.
- robots.txt  : 통합 sitemap 과 하위 사이트 sitemap 을 함께 알린다.

하위 사이트는 각자 sitemap.xml 을 만들고(build.py), 이 스크립트가 그것을 모아
호스트 단위 통합 sitemap 을 다시 쓴다. 새 글을 올린 뒤에는 이 스크립트만 한 번 돌리면 된다.

사용법: python3 build_hub.py
"""
import datetime
import os
import xml.etree.ElementTree as ET

ROOT = os.path.dirname(os.path.abspath(__file__))
SITE = "https://eum-studio.github.io"
# (이름, sitemap 경로, 통합본에 올릴 경로 필터)
# 하루이음은 대표 URL(홈·동적 게임·퍼즐)만 통합 sitemap에 올리고,
# 나머지 안내·정책 페이지는 /Games/sitemap.xml 이 담당한다.
SOURCES = [
    ("Prize", os.path.join(ROOT, "..", "cert-cbt", "sitemap.xml"), None),
    ("Blog", os.path.join(ROOT, "..", "info-blog", "sitemap.xml"), None),
    ("Games", os.path.join(ROOT, "Games", "sitemap.xml"),
     ["/", "/cup.html", "/match.html", "/tug.html", "/flip.html", "/rope.html", "/drop.html", "/brick.html", "/putt.html", "/snake.html", "/mole.html", "/block.html",
      "/rhythm.html", "/aim.html", "/trace.html", "/color.html",
      "/stack.html", "/memory.html", "/balance.html",
      "/catch.html", "/dodge.html", "/orbit.html",
      "/reflex.html", "/timing.html", "/jump.html",
      "/word.html", "/math.html", "/link.html"]),
]
NS = "{http://www.sitemaps.org/schemas/sitemap/0.9}"


def read_sitemap(path):
    out = []
    if not os.path.exists(path):
        print("  ! 없음:", path)
        return out
    tree = ET.fromstring(open(path, encoding="utf-8").read().strip())
    for url in tree.iter(NS + "url"):
        loc = (url.findtext(NS + "loc") or "").strip()
        if not loc:
            continue
        out.append({
            "loc": loc,
            "lastmod": (url.findtext(NS + "lastmod") or "").strip() or datetime.date.today().isoformat(),
            "changefreq": (url.findtext(NS + "changefreq") or "").strip() or "monthly",
            "priority": (url.findtext(NS + "priority") or "").strip() or "0.5",
        })
    return out


def main():
    today = datetime.date.today().isoformat()
    rows = [{"loc": SITE + "/", "lastmod": today, "changefreq": "weekly", "priority": "1.0"}]
    seen = {rows[0]["loc"]}
    for name, path, keep in SOURCES:
        items = read_sitemap(path)
        if keep is not None:
            prefix = SITE + "/" + name
            items = [it for it in items if it["loc"].replace(prefix, "", 1) in keep]
        added = 0
        for it in items:
            if it["loc"] in seen:
                continue
            seen.add(it["loc"])
            rows.append(it)
            added += 1
        print("  %s: %d URL (추가 %d)" % (name, len(items), added))

    parts = ['<?xml version="1.0" encoding="UTF-8"?>',
             '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for r in rows:
        parts.append('  <url><loc>%s</loc><lastmod>%s</lastmod><changefreq>%s</changefreq><priority>%s</priority></url>'
                     % (r["loc"], r["lastmod"], r["changefreq"], r["priority"]))
    parts.append("</urlset>\n")
    open(os.path.join(ROOT, "sitemap.xml"), "w", encoding="utf-8").write("\n".join(parts))

    robots = """User-agent: *
Allow: /

# 하위 사이트 sitemap (각 사이트 빌드가 생성)
Sitemap: %(s)s/Prize/sitemap.xml
Sitemap: %(s)s/Blog/sitemap.xml
Sitemap: %(s)s/Games/sitemap.xml

# 호스트 통합 sitemap (위 세 개 + 루트를 합친 것)
Sitemap: %(s)s/sitemap.xml
""" % {"s": SITE}
    open(os.path.join(ROOT, "robots.txt"), "w", encoding="utf-8").write(robots)
    print("sitemap.xml: %d URL / robots.txt 갱신" % len(rows))


if __name__ == "__main__":
    main()
