// Which level of the Server section shows: the list of servers, or one
// server's page (the server is `servers.shown`). Kept outside the view so
// the list's rows can open a page.
export const serverPage = $state({ open: false });
