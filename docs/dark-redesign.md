# HängaGBG 1.9 — dark community design

The app uses one dark palette across discovery, meetup details, profiles, friends,
private/group messages, forms, moderation and the Android splash/system bars.
The existing logo and two-second splash duration are retained.

## Navigation

- Header: inbox with unread count, friends, and a direct Settings shortcut.
- Bottom navigation: Discover, My plans, Create and Profile.
- An open private chat uses the full viewport and its own back button; global
  header and tabs are hidden until the user returns to the inbox.
- All categories remain in one horizontally scrollable row. Date shortcuts and
  the expanded filter form update the same filter state.

## Profile and Settings

The profile shows name, area, biography, spoken languages and upcoming organized
or joined meetups. Editing the profile/photo is a clearly named expandable section.
Email is not rendered on personal/public profile pages.

Settings contains interface language, email/password changes (email accounts),
Google account guidance, blocked members, sign-out, notices, About, support and
account deletion. Password/email changes still reauthenticate through the existing
Firebase flow. They preserve all public profile fields. Account deletion remains
collapsed and requires the existing confirmation and password/Google verification.
The public privacy page's account deletion instructions follow the new route.

## Artwork and accessibility

`meetup-scenes.webp` is generated category illustration (café, waterfront and park),
not a photograph submitted by an organizer. Every cover is labelled as an
illustrative image. Real profile images continue to come only from the user's
existing photo flow. Artwork is bundled locally; no external image host or new
tracking service is used. It is encoded as WebP to keep the added asset below 400 KB.

Controls use visible focus rings, safe-area spacing and labelled icons. Category
chips scroll rather than wrap or compress names. Private message actions are
revealed when a bubble receives focus/touch/hover and remain accessible by keyboard.
Destructive account actions have a separate visually marked section.

## Verification

Run `node --test backend/test/*.mjs` and `node --check app/src/main/assets/app.js`.
The UI tests cover account settings relocation, preserved profile fields during
account changes, password validation, Google deletion access, private email,
community joins and the existing chat/meetup actions. Android build verification
runs in the repository's existing APK workflow for both Firebase and demo builds.
