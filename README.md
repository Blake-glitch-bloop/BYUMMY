# reddit byummy version CAKEPARTY

A minimal Reddit-style app using Next.js App Router, Tailwind CSS, and the official Appwrite Web SDK. Posts and comments come from Appwrite; there is no mock feed fallback.

## Run locally

Copy `.env.example` to `.env.local` and fill in the public endpoint, project ID, and database ID. Collection IDs default to `posts` and `comments`.

```sh
pnpm install
pnpm dev
```

Open http://localhost:3000. Restart after changing environment variables. Never put an Appwrite API key in a `NEXT_PUBLIC_` variable or browser code.

## Expected schema

Provisioned through the configured `appwrite_mcp` server in database `cakeparty`. Appwrite now calls collections tables, attributes columns, and documents rows. This app uses the supported `TablesDB` Web SDK API; table IDs remain `posts` and `comments`. The historical COLLECTION_ID environment variable names are retained for compatibility.

| Collection | Attribute | Type | Required |
| --- | --- | --- | --- |
| posts | title | string, 300 | yes |
| posts | content | string, 10000 | yes |
| posts | authorId | string, 128 | yes |
| posts | authorName | string, 128 | yes |
| posts | voteCount | integer | yes |
| posts | createdAt | datetime | yes |
| comments | postId | string, 36 | yes |
| comments | content | string, 10000 | yes |
| comments | authorId | string, 128 | yes |
| comments | authorName | string, 128 | yes |
| comments | createdAt | datetime | yes |

A key index on `comments.postId` has been created. Queries use Appwrite's system `$createdAt` field for chronological ordering. The existing prototype uses table-level read and create permissions for `Role.any()`; the application checks the current session before submitting new posts or comments. Public update/delete permissions are not needed. Register `localhost` as a Web platform in Appwrite, and `127.0.0.1` if used.

## Behavior

- `/`: loads every post with cursor pagination, real comment totals, search, and sorting.
- `/post/[id]/`: loads one post and all of its comments. New post IDs work without a rebuild.
- `/submit/`: creates a post, then opens its detail page.
- Comment forms update the discussion after Appwrite confirms the write.
- Loading, empty, missing-post, configuration, and error states are explicit. Failed forms preserve the draft.
- Post and comment submissions read the current session through Appwrite `account.get()` before writing. `authorId` is the account ID; `authorName` is the trimmed display name, or email when no display name is set. Missing/expired sessions block submission with a sign-in message, while keeping the draft intact.
- The requested schema has no community field, so all persisted posts appear in `c/general`. Other hardcoded topics display empty filtered feeds.
- Votes display the stored `voteCount`; voting is not implemented. Bookmarks stay local to the browser tab.

The current public create permissions are unchanged. The session check blocks writes through the app, but database permissions and trusted author enforcement must be handled separately before production.

## Verify and build

```sh
pnpm test
pnpm typecheck
pnpm build
pnpm start
```

Next.js serves dynamic post URLs, while requests run in the browser using the Web SDK. Static export was removed so newly created post IDs do not need a rebuild.

## Authentication

- `/signup/` creates the account, creates an email/password session, verifies it with `account.get()`, and shows that the user is signed in.
- `/login/` signs in existing accounts. A `next` path returns users to their post or comment form after login.
- The navbar shows the current display name/email and Sign out when authenticated, and Sign In / Sign up when signed out.
- Post and comment forms wait for `account.get()`, then show only for signed-in users. Any failed account lookup is treated as logged out, and the hidden form is replaced by “Sign in to post.” The data layer rechecks the account for every submission.
- Appwrite manages persistent session cookies and its browser fallback. The app restores the account on reload/return, and refreshes auth state across tabs. Passwords are not saved by the app.
- Sessions last until logout or the project's Appwrite session expiry. Use the same local origin (`http://localhost:3000`) for signup, login, and posting.
- If signup succeeds but automatic sign-in fails, the page explains that the account exists and links to login, avoiding duplicate signup attempts.

To test the existing account: open http://localhost:3000/login/, enter the email and password used during signup, and sign in. Create a post, reload, and confirm the navbar still shows your name. Sign out and confirm the posting forms are hidden.
