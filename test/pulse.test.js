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
import { extractArticleContent, sanitizeArticleHtml } from '../server/extractor.js';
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

  it('sets isShort on YouTube /shorts/ URLs and ignores non-image media:content', () => {
    const xml = `<rss version="2.0" xmlns:media="http://search.yahoo.com/mrss/"><channel><item>
      <title>Quick Short</title>
      <link>https://www.youtube.com/shorts/dQw4w9WgXcQ</link>
      <media:content url="https://example.com/video.mp4" medium="video" />
    </item></channel></rss>`;
    const items = parseFeedXml(xml, { id: 'yt', name: 'YT', url: 'https://www.youtube.com/feeds/videos.xml', topic: 'social' });
    assert.equal(items.length, 1);
    assert.equal(items[0].isShort, true);
    assert.equal(items[0].image, 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg');
  });

  it('strips boilerplate summaries, returns null when empty, and extracts Google News publisher', () => {
    const xml = `<rss version="2.0"><channel>
      <item>
        <title>New chip unveiled &amp; tested</title>
        <link>https://example.com/chip</link>
        <description><![CDATA[<p>Fast new chip.</p> The post New chip unveiled appeared first on TechBlog.]]></description>
        <pubDate>Wed, 02 Dec 2026 10:00:00 GMT</pubDate>
      </item>
      <item>
        <title>Empty Summary Story</title>
        <link>https://example.com/empty</link>
        <description><![CDATA[Read More]]></description>
      </item>
    </channel></rss>`;
    const items = parseFeedXml(xml, { id: 't', name: 'T', url: 'https://example.com/rss', topic: 'tech' });
    assert.equal(items[0].summary, 'Fast new chip.');
    assert.equal(items[1].summary, null);
    assert.equal(items[1].dateEstimated, true);

    const gnXml = `<rss version="2.0"><channel><item>
      <title>Global Markets Rally - Reuters</title>
      <link>https://news.google.com/rss/articles/123</link>
      <description>&lt;a href="..."&gt;Click to read&lt;/a&gt;</description>
      <pubDate>2099-01-01T00:00:00Z</pubDate>
    </item></channel></rss>`;
    const gnItems = parseFeedXml(gnXml, { id: 'gn', name: 'Google News', url: 'https://news.google.com/rss', topic: 'world' });
    assert.equal(gnItems[0].title, 'Global Markets Rally');
    assert.equal(gnItems[0].sourceName, 'Reuters');
    assert.equal(gnItems[0].summary, null);
    assert.equal(gnItems[0].dateEstimated, true);
  });

  it('parses BBC World, BBC Arabic, The Verge, Engadget, The Economist, Polygon, and Sky Sports fixtures cleanly', () => {
    const fixtures = [
      { name: 'BBC World', lang: 'en', xml: '<rss version="2.0"><channel><item><title><![CDATA[World &amp; Summit]]></title><link>https://www.bbc.com/news/world-1</link><description><![CDATA[Summary &#8217;test&#8217;]]></description></item></channel></rss>' },
      { name: 'BBC Arabic', lang: 'ar', xml: '<rss version="2.0"><channel><item><title><![CDATA[قمة دولية جديدة]]></title><link>https://www.bbc.com/arabic/1</link><description><![CDATA[تفاصيل القمة الدولية]]></description></item></channel></rss>' },
      { name: 'The Verge', lang: 'en', xml: '<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Verge Atom</title><link rel="alternate" href="https://www.theverge.com/1"/><content type="html">&lt;p&gt;Hardware &amp;quot;news&amp;quot;&lt;/p&gt;</content></entry></feed>' },
      { name: 'Engadget', lang: 'en', xml: '<rss version="2.0"><channel><item><title>Engadget Review</title><link>https://www.engadget.com/1</link><description>Hands-on &amp;amp; review</description></item></channel></rss>' },
      { name: 'The Economist', lang: 'en', xml: '<rss version="2.0"><channel><item><title>Global Trade</title><link>https://www.economist.com/1</link><description>Analysis &amp;ndash; 2026</description></item></channel></rss>' },
      { name: 'Polygon', lang: 'en', xml: '<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Polygon Game</title><link rel="alternate" href="https://www.polygon.com/1"/><summary>Review &#x2014; great</summary></entry></feed>' },
      { name: 'Sky Sports', lang: 'en', xml: '<rss version="2.0"><channel><item><title>Premier League</title><link>https://www.skysports.com/1</link><description>Match report</description></item></channel></rss>' },
    ];
    for (const f of fixtures) {
      const items = parseFeedXml(f.xml, { id: f.name, name: f.name, url: 'https://example.com/rss', topic: 'world', lang: f.lang });
      assert.equal(items.length, 1, `Expected 1 item for ${f.name}`);
      assert.ok(items[0].title.length > 0);
      assert.ok(!items[0].title.includes('<![CDATA['));
    }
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

describe('Safe /api/read Extraction & Sanitization', () => {
  it('prioritizes article/main, preserves headings/lists/images, and strips nav/share/scripts', () => {
    const html = `
      <html><body>
        <nav><p>Navigation links that should be stripped from the output completely.</p></nav>
        <article>
          <h2>Main Story Heading</h2>
          <p>This is a substantial first paragraph of the article with enough text density to be preserved cleanly.</p>
          <div class="share-buttons"><p>Share this on Twitter and Facebook right now!</p></div>
          <ul><li>First key point in the article summary list</li><li>Second key point in the article summary list</li></ul>
          <figure><img src="https://example.com/photo.jpg" alt="Photo" /></figure>
          <script>alert('xss')</script>
        </article>
      </body></html>
    `;
    const res = extractArticleContent(html, 'https://example.com/post');
    assert.ok(res.contentHtml.includes('<h2>Main Story Heading</h2>'));
    assert.ok(res.contentHtml.includes('<p>This is a substantial first paragraph'));
    assert.ok(res.contentHtml.includes('<ul><li>First key point'));
    assert.ok(res.contentHtml.includes('<img src="https://example.com/photo.jpg" alt="Photo" loading="lazy" />'));
    assert.ok(!res.contentHtml.includes('Navigation links'));
    assert.ok(!res.contentHtml.includes('Share this on Twitter'));
    assert.ok(!res.contentHtml.includes('alert('));
  });

  it('sanitizes dangerous tags, event handlers, and javascript: URLs', () => {
    const dirty = `<p onclick="evil()">Hello <a href="javascript:alert(1)">bad</a> and <a href="https://example.com/ok">good</a><img src="javascript:alert(2)" /></p>`;
    const clean = sanitizeArticleHtml(dirty, 'https://example.com');
    assert.ok(!clean.includes('onclick'));
    assert.ok(!clean.includes('javascript:'));
    assert.ok(clean.includes('<a href="https://example.com/ok" target="_blank" rel="noopener noreferrer">good</a>'));
  });
});
