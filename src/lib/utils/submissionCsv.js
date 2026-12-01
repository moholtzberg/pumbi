export const SUBMISSION_COLUMNS = ['title', 'description', 'condition', 'category', 'requestedStartingBid', 'requestedBidIncrement'];
export const MAX_SUBMISSION_ROWS = 100;
export const emptySubmissionRow = () => Object.fromEntries(SUBMISSION_COLUMNS.map(key => [key, '']));
export const submissionRowHasContent = row => SUBMISSION_COLUMNS.some(key => row?.[key] != null && String(row[key]).trim() !== '');
const aliases = {
  title: ['title', 'lottitle', 'name'], description: ['description', 'details'], condition: ['condition'], category: ['category', 'group'],
  requestedStartingBid: ['requestedstartingbid', 'startingbid', 'startingprice', 'openingprice', 'startprice'],
  requestedBidIncrement: ['requestedbidincrement', 'bidincrement', 'increment']
};
export function submissionRowsFromSheet(sheet) {
  const rows = sheet.filter(row => row.some(value => value != null && String(value).trim()));
  if (rows.length < 2) throw new Error('The file needs column headings and at least one lot row.');
  const headers = rows[0].map(value => String(value).replace(/^\uFEFF/, '').toLowerCase().replace(/[^a-z0-9]/g, ''));
  if (!headers.some(key => aliases.title.includes(key))) throw new Error('Include a Title column in the file.');
  if (rows.length - 1 > MAX_SUBMISSION_ROWS) throw new Error('Import up to 100 lots at a time.');
  const mapped = rows.slice(1).map(values => Object.fromEntries(SUBMISSION_COLUMNS.map(key => {
    const index = headers.findIndex(header => aliases[key].includes(header));
    return [key, index < 0 ? '' : String(values[index] ?? '').trim()];
  }))).filter(submissionRowHasContent);
  if (!mapped.length) throw new Error('The file has no lot details to import.');
  return mapped;
}
