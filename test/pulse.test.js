import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  canonicalizeUrl,
  makeArticleId,
  decodeHtmlEntities,
  cleanText,
  detectLanguage,
  normalizeTitleForDedupe,
  parseFeedXml,
  sanitizeImageUrl,
} from '../server/parser.js';
import { clusterArticlesServer } from '../server/intelligence.js';
import { matchesBooleanQuery } from '../public/js/filters.js';

describe('URL Canonicalization & ID Stability', () => {
  it('strips utm_*, fbclid, fragments, trailing slash, and lowercases host', () => {
    const a = canonicalizeUrl('https://Example.COM/news/story/?utm_source=x&fbclid=123#top');
    const b = canonicalizeUrl('https://example.com/news/story');
    assert.equal(a, 'https://example.com/news/story');
    assert.equal(a, b);
    assert.equal(makeArticleId(a), makeArticleId(b));
    assert.equal(makeArticleId(a).length, 16);
  });

  it('rejects non-http(s) URLs', () => {
    assert.equal(canonicalizeUrl('javascript:alert(1)'), '');
    assert.equal(canonicalizeUrl('#'), '');
  });
});

describe('Entity Decoding & Text Cleaning', () => {
  it('decodes named, numeric, and hex entities and unwraps CDATA', () => {
    const raw = '<![CDATA[<p>Algeria&#8217;s &amp; France&#x2019;s &laquo;news&raquo;</p>]]>';
    assert.equal(cleanText(raw), 'Algeria’s & France’s «news»');
  });
});

describe('Language Detection', () => {
  it('detects Arabic, French, and English', () => {
    assert.equal(detectLanguage('الجزائر تطلق مشروعا جديدا للطاقة'), 'ar');
    assert.equal(detectLanguage("L'Algérie lance un nouveau projet dans le secteur de l'énergie"), 'fr');
    assert.equal(detectLanguage('Algeria launches a new renewable energy project'), 'en');
  });
});

describe('XML Feed Parser', () => {
  it('parses RSS 2.0 with CDATA and media:content', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
      <rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/">
        <channel>
          <item>
            <title><![CDATA[Algiers Tech Summit]]></title>
            <link>https://example.com/algiers-tech?utm_source=rss</link>
            <description><![CDATA[<p>Big event in Algiers.</p>]]></description>
            <media:content url="https://example.com/img.jpg?a=1&amp;b=2" medium="image" />
            <pubDate>Wed, 02 Dec 2026 10:00:00 GMT</pubDate>
          </item>
        </channel>
      </rss>`;
    const items = parseFeedXml(xml, { id: 'test', name: 'Test', url: 'https://example.com/rss', topic: 'tech' });
    assert.equal(items.length, 1);
    assert.equal(items[0].title, 'Algiers Tech Summit');
    assert.equal(items[0].url, 'https://example.com/algiers-tech');
    assert.equal(items[0].image, 'https://example.com/img.jpg?a=1&b=2');
  });

  it('parses Atom feeds with link rel="alternate"', () => {
    const xml = `<feed xmlns="http://www.w3.org/2005/Atom">
      <entry>
        <title>Atom Story</title>
        <link rel="alternate" href="https://example.com/atom-1" />
        <summary>Summary here</summary>
        <updated>2026-12-02T12:00:00Z</updated>
      </entry>
    </feed>`;
    const items = parseFeedXml(xml, { id: 'atom', name: 'Atom', url: 'https://example.com/atom', topic: 'world' });
    assert.equal(items.length, 1);
    assert.equal(items[0].url, 'https://example.com/atom-1');
  });

  it('converts YouTube URLs to hqdefault thumbnails', () => {
    assert.equal(
      sanitizeImageUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ'),
      'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
    );
  });
});

describe('Clustering & Boolean Search', () => {
  it('clusters similar titles across sources', () => {
    const now = Date.now();
    const arts = [
      { id: '1', title: 'Algeria announces new solar energy plan in Sahara', sourceName: 'APS', lang: 'en', publishedAt: now },
      { id: '2', title: 'Algeria announces new solar energy plan in Sahara desert', sourceName: 'TSA', lang: 'en', publishedAt: now },
    ];
    clusterArticlesServer(arts);
    assert.equal(arts[0].clusterSize, 2);
    assert.equal(arts[0].clusterId, arts[1].clusterId);
  });

  it('evaluates boolean search queries', () => {
    const art = { id: '1', title: 'AI in Algeria', summary: 'Tech news', sourceName: 'TSA', topic: 'ai', lang: 'en', region: 'DZ', image: 'x' };
    assert.equal(matchesBooleanQuery(art, '"AI" -crypto source:tsa lang:en has:image'), true);
    assert.equal(matchesBooleanQuery(art, '-algeria'), false);
  });
});
