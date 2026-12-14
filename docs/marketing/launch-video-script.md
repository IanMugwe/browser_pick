# Launch video script

Built in code with Remotion: see [`video.md`](video.md).

Main video: about 75 seconds, for the GitHub README, X/Twitter, LinkedIn
and YouTube. A 20-second vertical cut for Shorts, Reels and TikTok follows
at the end.

**Message:** _Every link, in the right browser and the right profile._
**Audience:** developers who juggle several browsers and profiles (work,
personal, clients) and fight sign-in flows that open in the wrong one.

---

## Before recording

- Create **demo profiles** in Chrome with neutral names (for example
  "Work", "Personal", "Client: Acme", "Testing"). Don't record your real
  profiles, bookmarks, email addresses or tabs.
- Use a clean desktop and wallpaper, hide the Dock if possible, set Do Not
  Disturb, and record at 1920×1080 or higher (macOS: ⇧⌘5 › Record).
- Install Browser Pick (`./scripts/install.sh`) and make sure "Ask Every
  Time" is on (status screen).
- Every scene below says what to run or click to reproduce it.

---

## Main video (about 75 s)

### Scene 1: The problem (0:00–0:10)

**On screen:** VS Code with a terminal. Type a CLI login command (or run
`open "https://github.com/login"`). The default browser jumps forward and
the page opens in the wrong account.
**Caption:** _Wrong browser. Wrong profile. Again._
**Voiceover:** "You click a link in VS Code, Slack or your terminal, and it
opens in the wrong browser, signed in as the wrong person."

### Scene 2: Why it hurts (0:10–0:18)

**On screen:** quick cuts: copying the URL, opening another browser,
switching profile, pasting, a sign-in page asking to log in again.
**Caption:** _Copy. Switch. Paste. Log in again._
**Voiceover:** "So you copy it, switch browsers, find the right profile,
paste it, and sign in again. Every time."

### Scene 3: Meet Browser Pick (0:18–0:24)

**On screen:** the app icon, then the name.
**Caption:** **Browser Pick**: _every link, in the right browser and
profile._
**Voiceover:** "Browser Pick fixes that."

### Scene 4: How it works (0:24–0:42)

**On screen:** in VS Code, click a link (or
`open "https://github.com/login"`). The Browser Pick window appears with
the destination `github.com`, the browsers and the profiles. Choose
**Google Chrome**, then type "work" in **Find a profile**, then press
Enter. Chrome opens in the Work profile.
**Captions:** _Any link from any app_ → _Pick a browser_ → _Pick a profile_
→ _Done._
**Voiceover:** "Make Browser Pick your default browser. Now every link
asks where to go. Pick the browser, pick the profile, press Enter. The link
opens exactly as it was sent, so sign-ins just work."

### Scene 5: Sign-in flows (0:42–0:52)

**On screen:** a CLI login (for example `gh auth login --web`) opens a
sign-in page; Browser Pick shows it; choose the account's profile; the
terminal shows success.
**Caption:** _OAuth and CLI logins land in the right account._
**Voiceover:** "Perfect for OAuth and command-line logins: GitHub, Google,
cloud consoles, AI tools. Sign in once, in the profile you meant."

### Scene 6: Remember my choice (0:52–1:00)

**On screen:** tick **Remember my choice**, then Open Link. Click another
link; it opens straight away with no window. Then show the status screen's
**Ask Every Time** button.
**Caption:** _Remember it, or ask every time. Your call._
**Voiceover:** "Want the same place every time? Tick Remember my choice.
Change your mind with one click."

### Scene 7: Private by design (1:00–1:08)

**On screen:** simple text cards over the app.
**Captions:** _No passwords or cookies read_ · _No URLs logged_ · _No
network requests_ · _Open source, MIT_
**Voiceover:** "Browser Pick never touches your passwords or cookies,
never logs your links and never phones home. It's open source."

### Scene 8: Call to action (1:08–1:15)

**On screen:** terminal running `./scripts/install.sh`, then the GitHub
page `github.com/IanMugwe/browser_pick`.
**Caption:** _Free and open source for macOS._
`github.com/IanMugwe/browser_pick`
**Voiceover:** "Install it in one command. Browser Pick, free on GitHub."

---

## Vertical cut (about 20 s)

| Time  | On screen                                                           | Caption                                     |
| ----- | ------------------------------------------------------------------- | ------------------------------------------- |
| 0–3   | Link opens in the wrong profile                                     | _POV: the link opened in the wrong account_ |
| 3–6   | Copy, switch, paste montage (fast)                                  | _every. single. time._                      |
| 6–15  | Click a link, the picker appears, choose Chrome, then "Work", Enter | _Browser Pick: you choose where links open_ |
| 15–20 | Icon and GitHub URL                                                 | _Free · open source · macOS_                |

Voiceover is optional; use on-screen text and a beat-driven track.

---

## Post copy

**Short (X/Twitter, Bluesky):**

> Tired of links opening in the wrong browser profile? I built Browser Pick,
> a tiny open-source macOS app that asks which browser and profile to use
> for every link. Great for OAuth and CLI logins.
> github.com/IanMugwe/browser_pick

**Longer (LinkedIn, Hacker News "Show HN"):**

> Show HN: Browser Pick – choose the browser and profile for every link on
> macOS. I use several Chrome profiles plus Brave and Safari, and links from
> VS Code, Slack and CLI logins kept landing in the wrong account. Browser
> Pick registers as the default browser and shows a small picker:
> destination, browser, profile, Open. It passes the URL through untouched
> (OAuth flows keep working), never reads cookies or passwords, never logs
> URLs. Built with Tauri 2, Rust and React. MIT licensed.

## Checklist before publishing

- [ ] No real profile names, email addresses, tabs or notifications visible.
- [ ] The final app icon is used (see `icon-prompt.md`).
- [ ] Captions burned in (many people watch muted).
- [ ] Ends on the GitHub URL for at least 3 seconds.
