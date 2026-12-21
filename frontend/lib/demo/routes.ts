// Report ids are made in the browser (localStorage), so they can't be pre-rendered
// as /app/reports/<id> pages in a static export. Use a query string instead.
export function reportHref(id: string) {
  return `/app/reports/view?id=${encodeURIComponent(id)}`;
}
