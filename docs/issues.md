# Issue log

Items recorded for later work. Recording an issue does not change the app or deploy a fix.

## 001 — Fill the full iPhone screen with the background image

- **Status:** Open
- **Reported:** 3 December 2026
- **Observed:** The image now reaches the top of the iPhone screen, but a green bar remains at the bottom when no favourite trails have been added. With trails added, the background looks correct.
- **Expected:** The ski image fills typical phone screens from top to bottom, including the empty state and bottom safe area. Scrolling should not reveal the solid green background. Preserve the working coverage at the top.
- **Acceptance:** Check empty and populated home views on iPhone 13 and typical shorter/taller phone viewports, including scrolling and overscroll. No green gap should appear below the image.

## 002 — Let users choose their quiet hours

- **Status:** Open
- **Reported:** 3 December 2026
- **Current behaviour:** Change notifications use fixed quiet hours of 22:00–07:00 Finnish time.
- **Expected:** Users can choose and save their own quiet-hour start and end times in settings instead of being restricted to the fixed schedule.
- **Acceptance:** The scheduler and retries respect each user's saved hours in `Europe/Helsinki`, including overnight ranges and daylight saving transitions. Keep the existing morning-summary schedule working, and make its relationship to quiet hours clear in settings.
