// Presentation obeys the same inclusive source boundary as its producers.
export const scopeStart = '2022-01-01';
const dates = new Set(['date','quote_date','price_date','position_date','snapshot_date',
  'observation_date','transaction_date','transaction_day','trade_date','publication_date',
  'published_at','published','published_date','source_published_at','actual_published_at',
  'source_publication_date','source_date','period_end','period_end_date','last_trading_date',
  'valid_price_through','decision_at','event_at','snapshot_day','position_day','observation_day',
  'Date','TIME_PERIOD','Transaktionsdatum','Transaction date','Publiceringsdatum','Publication date',
  'publishedAt','publicationDate','pubDate','publish_date','publishDate','releaseTime',
  'basis_date','baseline_date','entry_date','exit_date','entry_at','exit_at','payment_date',
  'window_end','source_day','exercise_to','report_date','regularMarketTime']);
function day(value) {
  if (typeof value === 'string') {
    if (/^\d{4}-\d{2}-\d{2}(?:$|[T ])/.test(value)) return value.slice(0,10);
    const match=value.match(/^(\d{2})[./](\d{2})[./](\d{4})$/);
    if (match) return `${match[3]}-${match[2]}-${match[1]}`;
  }
  if (typeof value === 'number') {
    if (Number.isInteger(value) && value>=19000101 && value<=20991231) {
      const text=String(value);return `${text.slice(0,4)}-${text.slice(4,6)}-${text.slice(6)}`;
    }
    const seconds=value>=1e11 ? value/1000 : value;
    if (seconds>=315532800 && seconds<=4102444800) return new Date(seconds*1000).toISOString().slice(0,10);
  }
  return null;
}
export function assertDataScope(value, location='$') {
  if (Array.isArray(value)) { value.forEach((v,i)=>assertDataScope(v,`${location}[${i}]`));return; }
  if (!value || typeof value !== 'object') return;
  const end=day(value.period_end ?? value.attributes?.period_end ?? value.attributes?.extra?.period_end);
  for (const field of ['period_id','periodId','fiscal_period','report_period']) {
    const match=String(value[field] ?? '').match(/^(?:FY)?((?:19|20)\d{2})(?:[-_ ]?(?:Q[1-4]|H[12]|FY|Annual))?$/i);
    if (match && Number(match[1])<2022 && !(end && end>=scopeStart)) throw new Error(`Information före ${scopeStart}: ${location}.${field}`);
  }
  for (const [field,child] of Object.entries(value)) {
    const date=dates.has(field) ? day(child) : null;
    if (date && date<scopeStart) throw new Error(`Information före ${scopeStart}: ${location}.${field}`);
    assertDataScope(child,`${location}.${field}`);
  }
}
