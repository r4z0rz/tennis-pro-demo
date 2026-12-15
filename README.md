# Tennis Pro Analytics

**Tennis video analysis for amateur players, from a phone clip.** You film a swing or a rally and get a scored breakdown of the stroke, a 3D replay of your body and racket, and for full rallies, every shot and bounce on a timeline.

This repository is a showcase. The app itself is private, so there is no app code, models or training data here.

**▶ Live demo:** [r4z0rz.github.io/tennis-pro-demo](https://r4z0rz.github.io/tennis-pro-demo/) has two replays of the app's exported results, played frame by frame:
- **Swing:** body, racket and swing phases drawn over a 20-second practice clip.
- **[Rally](https://r4z0rz.github.io/tennis-pro-demo/#rally):** the ball track, both players, every hit and bounce, and the rally count, for a 17-second back-of-court rally with no sound. Each event is marked right or wrong after a check by eye.

**🎬 Walkthrough:** [90 seconds of the real app analysing the practice clip](https://r4z0rz.github.io/tennis-pro-demo/media/walkthrough.mp4).

[![The result screen after analysis, then the swing replayed in video and 3D](media/result.gif)](https://r4z0rz.github.io/tennis-pro-demo/media/walkthrough.mp4)

## What it does

| Workflow | What you get |
|---|---|
| **Single Shot** | One stroke clip, up to 12 s. A score out of 10, the one thing to fix first, every phase of the swing measured (turn, drop, contact, extend, finish), and a 3D replay that matches your handedness and racket. |
| **Pro Cockpit** | Everything in one place: your swing beside a pro's, synced by phase, with kinematics charts and drills. |
| **Match** | A full match or practice video. Each rally is found and indexed, with dead time skipped, hits and bounces on a timeline, and court position when the court lines are visible. |
| **3D swing view** | A rigged 3D figure driven by the measured pose, with the racket attached at the measured grip. You can scrub to any frame, pause on contact, or view from the side, back or top. |

The app is a progressive web app. It runs in the browser on a phone or desktop, works offline, and can analyse a clip on the device without uploading it. On a desktop it can also use a local analysis server, which is faster and more accurate. The interface is in English and Russian.

<p>
<img src="media/3-result-desktop.jpg" width="66%" alt="Desktop result: score 9.2 out of 10, forehand, three swings, with the video and the 3D replay side by side">
<img src="media/3-result-phone.jpg" width="30%" alt="Phone result screen with the score and the next thing to work on">
</p>
<p>
<img src="media/5-kinematics-desktop.jpg" width="66%" alt="Kinematics: racket angle through the swing with the phases aligned, a technique profile, and frames from each phase">
<img src="media/4-studio-phone.jpg" width="30%" alt="Phone view of the tracked video above the 3D replay">
</p>

## How it works

```mermaid
flowchart LR
  A[Phone clip] --> B{Where to analyse}
  B -->|In the browser, nothing uploaded| C[Pose model<br/>plus ONNX Runtime Web]
  B -->|Local analysis server| D[FastAPI<br/>ffmpeg: constant frame rate]
  D --> E[Pose · person detector<br/>racket keypoints · ball tracker<br/>ONNX Runtime, CoreML / GPU]
  C --> F[Swing finder and<br/>phase timing]
  E --> F
  F --> G[Measures and score<br/>against forehand, backhand<br/>and serve ranges]
  G --> H[Result card · 3D replay<br/>kinematics · drills · exports]
  E --> I[Match: hits and bounces<br/>from sound, or from the<br/>ball's path when silent]
  I --> J[Rally timeline · replay]
```

- **Tracking.** Every frame gets a body pose (33 landmarks), a person box and racket keypoints (handle, throat, hoop, tip). Match video also gets a ball position. The server first converts the video to a constant frame rate, so the timestamp, pose, racket and ball of each frame stay in sync.
- **Swings.** Swings are found from the speed of the hand and racket. Each is split into five phases, and only phases the camera angle can show are graded. A front-on clip, for example, gets a contact grade and timings for the rest.
- **Hits and bounces in a match.** With sound, the racket's impact noise times each hit. Without sound, the ball's path alone is used. A two-stage model scores each candidate turn in the ball's flight, then looks at it beside its neighbours, to tell a hit from the bounce just before it or from the top of a serve toss.
- **3D.** The measured pose drives a rigged figure. Racket tip alignment, handedness and grounded feet are checked by automated audits on reference clips.

**Stack:** vanilla JavaScript PWA, Three.js, ONNX Runtime Web, Python with FastAPI, ONNX Runtime (CoreML on Apple Silicon), ffmpeg and OpenCV, the MediaPipe pose landmarker, a YOLO11n person detector, and racket-keypoint and ball-tracking models, and Capacitor for a native shell. It is about 96,000 lines of JavaScript and Python, with 200 JavaScript unit tests, server API tests, scripted browser tests at phone and desktop sizes, and tracking and 3D audits.

## How accurate it is

Every figure below is measured on clips the model wasn't tuned on. Anything the app can't measure is left out rather than estimated.

**Swing tracking**, on the 20-second practice clip in the demo: the body was tracked in 100% of frames and the racket in 100%. There were 5 arm-angle flips, against a target of 0, so this is still being worked on. The server took 11.7 s for the 20-second clip.

**Hit detection in rallies**, within ±0.1 s. Found is the share of real hits the app finds. Correct is the share of the app's hits that are real.

| Footage | Hits found | Hits correct |
|---|---|---|
| Broadcast clips with sound (6 clips, each held out in turn) | 91% | 88% |
| Broadcast clips without sound (95 clips, held out by game) | 78% | 83% |
| Amateur clay-court clips without sound (35 clips, held out by video) | 44% | 52% |
| Back-of-court videos, near player (10 videos, never trained on) | 32 of 36 | – |

**Bounces:** 92% found and 84% correct on the broadcast clips with sound, and 88% found and 92% correct without sound.

**The rally in the demo**, checked event by event against the video: 1 rally, as in the video. Of the 11 real hits, 7 were found on the right player, 1 was put on the wrong player and 3 were missed, including the serve. There were 3 picks that weren't hits. All 10 bounces it marked are real bounces, and it missed 1. The video is from the public tenis-backview Kaggle set. It isn't shown because it belongs to its filmers.

**Not validated yet:**
- **Amateur footage:** this is the target, and the main open problem. Hit detection there is at 44% found, the far player's hits are hard to separate from bounces, and only 16 of 25 rally gaps on the back-of-court videos hold exactly one far-player hit.
- **Line calls and ball speed:** IN/OUT accuracy, ball speed and spin aren't validated against ground truth. The app doesn't show them as measured.
- **Scoring:** points aren't scored automatically yet.

## Status

Working prototype, in active development and used privately. The swing analysis is the most mature part. Match analysis on amateur phone footage is the current focus.

---

Screenshots, video and results here are shared for viewing only and are not licensed for reuse. The demo page in this repository (`index.html`, `demo/`) was written for this showcase and shares no code with the app.
