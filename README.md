# ReadLog Phone

A reading timer for your phone that works with no internet and with your PC off. It's
a web page you install from Chrome ("Add to home screen"), so it opens like an app.

How it fits with ReadLog:

1. **Readings go to the phone as a file.** In ReadLog, open **Phone** and click
   **Download readings for the phone**. Email the file to yourself, save it on the phone,
   and in the app tap **Readings → Load readings file**. Do this again when you add readings.
2. **You log on the phone.** Pick a reading, tap **Start**, then **Pause** or **Stop**.
   When you stop, add pages, a section or notes, and save. The timer keeps running if you
   close the app or the phone sleeps, because it only stores when you started.
3. **Sessions come back as a file.** In **Log**, tap **Send to ReadLog**, choose Gmail (or
   any messaging app) and send it to yourself. On the PC, save the attachment, open
   **Phone** in ReadLog and choose the file. You see every session before anything is
   added, and sessions already imported are skipped, so sending twice is harmless.

Your readings and sessions are stored only in Chrome on the phone (this site's storage).
Nothing is uploaded anywhere. Two cautions:

- Clearing Chrome's data for this site deletes sessions you haven't sent.
- Uninstalling the app from the home screen can do the same. Send first.

## Putting it on GitHub Pages (once)

A phone only lets a web page work offline if it comes from a secure (https) address.
GitHub Pages gives these files one for free. Only these files go there, never your data.

1. On github.com, click **New repository**. Name it `readlog-phone`, make it **Public**
   (free Pages needs that; the code has nothing private in it), and create it.
2. Click **uploading an existing file**, and drag in everything in this folder:
   `index.html`, `app.js`, `app.css`, `sw.js`, `manifest.webmanifest`, the three `icon-*.png`
   files, and this README. Click **Commit changes**.
3. In the repository go to **Settings → Pages**. Under *Build and deployment* choose
   **Deploy from a branch**, branch **main**, folder **/ (root)**, and **Save**.
4. After a minute or two the page shows your address, like
   `https://YOUR-NAME.github.io/readlog-phone/`. Paste it into ReadLog's **Phone** page
   so you have it handy.
5. On your Pixel, open that address in **Chrome**, tap the **⋮** menu and choose
   **Add to home screen** (or **Install app**). Open it once while online, and from then
   on it works offline.

## Changing it

It's three plain files with no build step: `index.html` (the screens), `app.css` (the
look) and `app.js` (everything it does, with comments). Edit them on GitHub (the pencil
icon) or upload new versions.

**After any change, open `sw.js` and raise `VERSION`** (for example `rlp-1` → `rlp-2`).
That's what tells phones to fetch the new files. The next time you open the app online
it picks them up in the background, and the time after that you'll see them. Your
sessions aren't touched by updates.

## The two files

Both are plain JSON, so you can open them in any text editor.

- **Readings file** (ReadLog → phone): `{"app": "readlog-phone", "kind": "readings", "readings": [...]}`.
  Each reading has its ReadLog `id`, `title`, `authors`, `category`, `status`, `due` and
  `next_page`.
- **Sessions file** (phone → ReadLog): `{"app": "readlog-phone", "kind": "sessions", "sessions": [...]}`.
  Each session has a `uid` (the phone's id for it), `reading_id`, `date`, `started_at`,
  `ended_at`, `minutes` (time running, without pauses), `start_page`, `end_page`,
  `section`, `notes` and `finished`. The phone shares it as a `.txt` file (Chrome on Android won't share
  `.json` files); the contents are JSON all the same, and ReadLog takes either.
