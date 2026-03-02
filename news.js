export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 's-maxage=120');

  const FEEDS = [
    { name: 'AL JAZEERA',    url: 'https://www.aljazeera.com/xml/rss/all.xml' },
    { name: 'BBC MIDDLE EAST', url: 'https://feeds.bbci.co.uk/news/world/middle_east/rss.xml' },
    { name: 'REUTERS',       url: 'https://feeds.reuters.com/reuters/worldNews' },
  ];

  const KW = ['kuwait','iran','gulf','missile','drone','airspace','evacuat','shelter','strike','attack','military','war','ceasefire','conflict','bomb','civilian','embassy'];

  function relevant(title, desc) {
    const t = (title + ' ' + desc).toLowerCase();
    return KW.some(k => t.includes(k));
  }

  function parseRSS(xml, sourceName) {
    const items = [];
    const itemRegex = /<item[^>]*>([\s\S]*?)<\/item>/gi;
    let match;
    while ((match = itemRegex.exec(xml)) !== null) {
      const block = match[1];
      const get = (tag) => {
        const m = block.match(new RegExp(`<${tag}[^>]*><!\\[CDATA\\[([\\s\\S]*?)\\]\\]><\\/${tag}>|<${tag}[^>]*>([^<]*)<\\/${tag}>`, 'i'));
        return m ? (m[1] || m[2] || '').trim() : '';
      };
      const title = get('title');
      const desc = get('description');
      const link = get('link') || get('guid');
      const pubDate = get('pubDate');
      if (title && relevant(title, desc)) {
        items.push({ title, description: desc.replace(/<[^>]+>/g,'').substring(0,200), link, pubDate, source: sourceName });
      }
    }
    return items;
  }

  let allItems = [];

  await Promise.allSettled(
    FEEDS.map(async feed => {
      try {
        const r = await fetch(feed.url, {
          headers: { 'User-Agent': 'Mozilla/5.0 (compatible; EmergencyBot/1.0)' },
          signal: AbortSignal.timeout(8000)
        });
        const xml = await r.text();
        const items = parseRSS(xml, feed.name);
        allItems = [...allItems, ...items];
      } catch(e) { /* skip failed feed */ }
    })
  );

  // Sort newest first, deduplicate, return top 10
  allItems.sort((a, b) => new Date(b.pubDate||0) - new Date(a.pubDate||0));
  const seen = [];
  const unique = allItems.filter(item => {
    const key = (item.title||'').toLowerCase().substring(0, 30);
    if (seen.includes(key)) return false;
    seen.push(key);
    return true;
  }).slice(0, 10);

  res.status(200).json({ items: unique, fetchedAt: new Date().toISOString(), count: unique.length });
}
