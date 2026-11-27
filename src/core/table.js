/* 纯逻辑：表格文本解析、列名猜测、去重、环比与排行。不依赖 DOM，便于自测。 */
window.App = window.App || {};

App.table = (function () {
  /** 把粘贴的文本解析成二维数组，自动判断制表符或逗号 */
  function parseText(text) {
    const raw = String(text || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const lines = raw.split('\n').filter(function (line, idx, arr) {
      // 保留中间空行无意义，直接剔除纯空行
      return line.trim() !== '';
    });
    if (!lines.length) return [];

    const sample = lines.slice(0, 3).join('\n');
    const tabs = (sample.match(/\t/g) || []).length;
    const commas = (sample.match(/,/g) || []).length;
    const delim = tabs >= commas ? '\t' : ',';
    return lines.map(function (line) { return splitLine(line, delim); });
  }

  /** 按分隔符切分，支持双引号包裹（含转义 ""） */
  function splitLine(line, delim) {
    const out = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQuotes) {
        if (ch === '"') {
          if (line[i + 1] === '"') { cur += '"'; i++; }
          else inQuotes = false;
        } else {
          cur += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === delim) {
        out.push(cur.trim());
        cur = '';
      } else {
        cur += ch;
      }
    }
    out.push(cur.trim());
    return out;
  }

  const HEADER_HINTS = {
    workName: ['作品', '标题', 'name', 'title', '内容', '视频名', '笔记'],
    date: ['日期', 'date', '时间', '发布日'],
    platform: ['平台', 'platform', '渠道'],
    views: ['播放', 'view', '浏览', '曝光'],
    fans: ['粉丝', 'fans', '涨粉', '新增粉'],
    likes: ['点赞', 'like', '赞'],
    comments: ['评论', 'comment'],
    saves: ['收藏', 'save', '分享']
  };

  /** 按表头猜列映射，返回 { field: columnIndex } */
  function guessMapping(headerRow) {
    const map = {};
    (headerRow || []).forEach(function (cell, idx) {
      const text = String(cell || '').toLowerCase();
      Object.keys(HEADER_HINTS).forEach(function (field) {
        if (map[field] !== undefined) return;
        if (HEADER_HINTS[field].some(function (hint) { return text.indexOf(hint.toLowerCase()) >= 0; })) {
          map[field] = idx;
        }
      });
    });
    return map;
  }

  const REQUIRED = ['workName', 'date', 'platform'];
  const NUMERIC = ['views', 'fans', 'likes', 'comments', 'saves'];

  /** 判断映射是否可用，返回 { ok, missing } */
  function validateMapping(mapping) {
    const missing = REQUIRED.filter(function (f) { return mapping[f] === undefined || mapping[f] === null || mapping[f] === ''; });
    return { ok: missing.length === 0, missing: missing };
  }

  /** 把二维数据按映射转成记录数组 */
  function mapRows(rows, mapping, hasHeader) {
    const body = hasHeader ? rows.slice(1) : rows;
    const out = [];
    body.forEach(function (row) {
      if (!row || row.every(function (c) { return c === ''; })) return;
      const rec = {};
      Object.keys(mapping).forEach(function (field) {
        const idx = mapping[field];
        if (idx === undefined || idx === null || idx === '') return;
        const raw = row[idx];
        if (NUMERIC.indexOf(field) >= 0) {
          rec[field] = toNumber(raw);
        } else {
          rec[field] = String(raw === undefined || raw === null ? '' : raw).trim();
        }
      });
      out.push(rec);
    });
    return out;
  }

  /** 数字解析：支持 1.2万 / 3,456 / 1.5k */
  function toNumber(raw) {
    if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
    let text = String(raw === undefined || raw === null ? '' : raw).trim();
    if (!text) return 0;
    text = text.replace(/[,\s]/g, '');
    let mult = 1;
    if (/万$/.test(text)) { mult = 10000; text = text.replace(/万$/, ''); }
    else if (/w$/i.test(text)) { mult = 10000; text = text.replace(/w$/i, ''); }
    else if (/k$/i.test(text)) { mult = 1000; text = text.replace(/k$/i, ''); }
    const num = parseFloat(text);
    if (!Number.isFinite(num)) return 0;
    return Math.round(num * mult);
  }

  function keyOf(record) {
    return String(record.workName || '').trim() + '||' + String(record.date || '').trim();
  }

  /**
   * 对导入记录去重。existing 为已有记录数组。
   * 返回 { fresh, duplicates }
   */
  function dedupe(incoming, existing) {
    const seen = {};
    (existing || []).forEach(function (r) { seen[keyOf(r)] = r; });
    const fresh = [];
    const duplicates = [];
    (incoming || []).forEach(function (r) {
      const key = keyOf(r);
      if (seen[key]) { duplicates.push(r); return; }
      seen[key] = r;
      fresh.push(r);
    });
    return { fresh: fresh, duplicates: duplicates };
  }

  function sumOf(records, field) {
    return (records || []).reduce(function (acc, r) { return acc + (Number(r[field]) || 0); }, 0);
  }

  /** 互动率：(赞+评+藏)/播放，播放为 0 时返回 0 */
  function engagementRate(records) {
    const views = sumOf(records, 'views');
    if (!views) return 0;
    const interactions = sumOf(records, 'likes') + sumOf(records, 'comments') + sumOf(records, 'saves');
    return interactions / views;
  }

  /** 环比：返回 { current, previous, diffText, pct } */
  function compare(currentValue, previousValue) {
    const cur = Number(currentValue) || 0;
    const prev = Number(previousValue) || 0;
    let pct = null;
    if (prev === 0) pct = cur === 0 ? 0 : null;
    else pct = ((cur - prev) / prev) * 100;
    let text;
    if (prev === 0 && cur === 0) text = '持平';
    else if (prev === 0) text = '新增';
    else text = (pct > 0 ? '+' : '') + pct.toFixed(1) + '%';
    return { current: cur, previous: prev, pct: pct, text: text };
  }

  function ranking(records, field, limit) {
    return (records || [])
      .slice()
      .sort(function (a, b) { return (Number(b[field]) || 0) - (Number(a[field]) || 0); })
      .slice(0, limit || 10);
  }

  /** 按日期区间筛选记录 */
  function inRange(records, startIso, endIsoExclusive) {
    return (records || []).filter(function (r) {
      return r.date && r.date >= startIso && r.date < endIsoExclusive;
    });
  }

  return {
    parseText: parseText,
    splitLine: splitLine,
    guessMapping: guessMapping,
    validateMapping: validateMapping,
    mapRows: mapRows,
    toNumber: toNumber,
    keyOf: keyOf,
    dedupe: dedupe,
    sumOf: sumOf,
    engagementRate: engagementRate,
    compare: compare,
    ranking: ranking,
    inRange: inRange,
    REQUIRED: REQUIRED,
    NUMERIC: NUMERIC
  };
})();