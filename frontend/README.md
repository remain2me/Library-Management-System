# Campus Library frontend prototype

React + Vite preview for the guest catalog, four role sign-ins and role-specific dashboards. In VS Code, run npm install and npm run dev inside frontend; npm test checks the demo logic; npm run build produces dist.

Use the demo fill button; do not enter real credentials. The role switch and simulated student borrower's actions are UI only and reset on refresh. Student and faculty can simulate reservations and renewals. Librarian and admin controls show interface previews, not live mutations. No backend requests, real accounts, real inventory, AI calls or production authorization.

Integration pending: the current backend advertises admin login and Google login; the requested Student, Faculty, and Librarian ID sign-in contracts have not been verified. Confirm endpoints, permissions and session behavior with the backend teammate before connecting. Treat AI features and catalog availability as separate sources; never put secrets or database access in frontend code.

The catalog is a static snapshot of `backend/prisma/seed-demo.js` (30 titles). The listed total copy counts come from the seed; current availability is simulated. The demo student starts pending. Sign in as Librarian and open Student verification to verify the demo student as Regular or PhD, then return to Student sign-in in the same browser tab. This is in-memory state. No actual role changes, borrowing limits or policy values are sent or stored.

Demo stock and holds share tab-local state across borrower roles. Available title: 24-hour hold; unavailable title: waitlist with no pickup deadline. Cancellation releases a hold and expired holds stop counting against stock. The clock is checked in the prototype; production must use backend timestamps and limits. `bookPreview` accepts the backend `book.overview` field. The current backend exposes authenticated GET /api/books/:id and librarian-only POST /api/books/:id/overview. This guest catalog does not call either, and any sample overview is labeled. Integration requires an agreed guest catalog contract or a real authenticated session, plus a safe test environment.


## Live book-overview connection
On the localhost preview, the optional connection defaults to http://127.0.0.1:5000. To use a different trusted HTTPS backend, set VITE_LMS_API_ORIGIN and rebuild. Open a seeded book, choose Connect to overview API and sign in with an authorized backend test admin (not the demo credentials). The session token lives only in memory. The client looks up the seed ISBN, verifies title and author, then reads the saved overview using the backend ID. It never calls the generation route or writes catalog or database records. Demo mode still uses labeled samples. A missing or unsaved book is reported as such in connected mode.
