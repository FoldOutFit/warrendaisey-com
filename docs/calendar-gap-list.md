# Calendar gap list

Compared with Notion Calendar’s product page, help center, and release notes (checked December 10, 2026): [Notion Calendar](https://www.notion.com/product/calendar), [Scheduling & availability](https://www.notion.com/help/availability-blocking-and-time-zones), [Getting started](https://www.notion.com/help/guides/getting-started-with-notion-calendar), [Manage calendars & events](https://www.notion.com/help/manage-your-calendars-and-events), [Time zones](https://www.notion.com/help/time-zones), [Keyboard shortcuts](https://www.notion.com/help/notion-calendar-keyboard-shortcuts), [Settings, including the menu bar](https://www.notion.com/help/notion-calendar-settings), [Conferencing](https://www.notion.com/help/notion-calendar-connections), and the [February 18, 2025 release](https://www.notion.com/releases/2025-02-18).

Warren’s app stays a private Google Calendar client. A booking or an invite email happens only after he approves it in the app.

| Notion Calendar | This app today | Build or skip |
| --- | --- | --- |
| Day, week, and month grids, plus a schedule list | Day, week, month, and agenda, with the Duo fold split | Keep. Already built. |
| All-day and multi-day events, including drag across days | All-day and multi-day create, edit, and display, Eastern time, Google’s exclusive all-day end | Keep. Already built. |
| Several Google calendars in a sidebar, show or hide each, per-calendar color, and a default calendar for new events | The worker returned one list and every event used `primary` | Build. Sidebar toggles, colors from Google, and a calendar picker on the event. Shift-click sets the default. Changing a calendar’s color inside Google is out of scope; we show the color Google already stores. |
| Outlook and iCloud accounts | One Google account on `wd-calendar` | Skip. Connecting those accounts needs new OAuth apps. This worker stays on the existing Google client. |
| Notion databases, docs, and dragging database items | Not a Notion workspace client | Skip. There is no Notion API on this site. |
| Share availability: a recurring scheduling link and a one-off link of hand-picked slots. Working hours, duration, buffer, notice, how far ahead, conflict avoidance across chosen calendars | No public booking | Build, with a difference: choosing a slot files a pending request. Warren approves it before anything is written to Google. The public page shows open slots only, never event titles. |
| A booked meeting is created immediately, and guests can reschedule or cancel from the event | Would email people and write the calendar without Warren | Skip the automatic book, reschedule, and cancel. Those would change Google or send mail with no approval. Decline and a new request cover a change of time. |
| Avoid conflicts from accepted, tentative, focus, and out-of-office events | Free/busy from the calendars he leaves visible | Build via Calendar `freeBusy`. The existing `https://www.googleapis.com/auth/calendar` scope includes that. No new scope if the refresh token already has it. If a token was minted narrower, free/busy returns 403 until that token is re-consented. Do not change the Mail token. |
| Menu bar with the next meeting, a countdown, and Join | No menu bar | Build a compact Next up strip in the page. A website cannot own the macOS or Windows menu bar, so the system-wide shortcut and menu-bar settings are skipped. |
| Primary time zone plus extra zone columns, rename, reorder, and “travel” with `Z` | Eastern only | Build one secondary zone column. Eastern stays the default and the zone events are saved in. A full stack of four zones and temporary travel is skipped so the phone grid stays readable. |
| Search, including Notion AI over the calendar | No search | Build title, place, notes, and guest search, including a wider Google query. Notion AI is skipped. |
| Keyboard shortcuts, `?` for the list, `T` `J` `K` `N` | Mouse and the on-screen controls | Build `?`, `T`, `J`, `K`, `N`, `B`, `C`, `S`, `/`, `1`–`4`, and Delete on a focused event (still confirms). Global shortcuts while another app is focused are skipped. |
| Reminders and desktop or browser notifications | Web push about 15 minutes before, plus the 15-minute worker cron | Keep that push. Add an optional popup reminder on the event. Do not add Google email reminders. |
| Event colors | Calendar color only | Build Google’s event color ids. |
| Guests, RSVP, optional guests | No guests | Build guest entry and RSVP display. Invites use `sendUpdates=none` unless he checks “Email these guests” on the confirm step. |
| Google Meet by default, plus Zoom and custom links | Location is a text field | Build a Google Meet checkbox (`conferenceData`). Zoom’s login is skipped. A custom link can go in Place or Notes. |
| Click or drag to create, drag to move and resize, including touch | Click an event or the + button | Build pointer drag to create, move, and resize, including touch. A move still opens the confirm step before Google is written. |
| Recurring events, edit this one or the series | `singleEvents` already expands instances, but the form cannot set a rule or choose the series | Build daily, weekly, monthly, and yearly rules, and “this event” or “the whole series” when saving. |
| Focus time, out of office, birthday event types | Ordinary events | Skip the special Google types. Yearly repeat covers a birthday. Focus and out-of-office are Workspace-specific in Notion’s own notes. |
| Bulk edit, rooms, travel time, busy/free and public/private | Not present | Skip. They are not in the requested set and they widen the write API. |
| 12 languages | English | Skip. This is one person’s private app. |
| Scheduling link expiration and a max booking window | Not present | Build the window as “days ahead” and minimum notice. A separate expiration date is skipped; turning the link off is the cutoff. |

Storage for links and pending requests is a new `BOOK` KV binding. The existing `PUSH` namespace stays for web push only.
