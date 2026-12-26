# EyeSplash

Paint and move around an app with nothing but your eyes. Look somewhere, close your eyes for a moment, and paint lands where you looked. A prototype that runs in the phone's browser.

## Run it

    cd eyesplash && python3 -m http.server 8000     # http://localhost:8000

The camera needs `https://` or `localhost`. No build step.

## Controls

| You do | It does |
|---|---|
| Look | Moves the ring; the nearest button lights up |
| Short, meant blink (over 0.22 s, you hear a tone) | Chooses the button, or paints. Longer means a bigger splash |
| Long blink (over 1.5 s, two low tones) | Back, or the menu while painting |
| Normal blink | Nothing |

Brushes: **Splash**, **Follow** (a line that follows your eyes between two blinks), **Join** (straight lines from blink to blink). Settings can switch to choosing by staring, or steering with the head. "Try it with a finger or mouse" needs no camera.

## How it works

1. MediaPipe Face Landmarker finds the irises, eyelids and head, entirely on the device.
2. You follow nine dots. `gaze.js` fits a ridge regression from those features to the screen, and picks its settings by leaving out one dot at a time.
3. A One Euro filter steadies the point. Three slow blinks set the threshold for your eyes.
4. Closing lids disturb the reading, so a blink uses the spot you rested on just before.

## Limits

- A front camera is far coarser than a dedicated eye tracker, hence the big buttons. Light, a propped-up phone and a still head matter most. Moving or turning the phone means calibrating again.
- A web page can only control itself, not other apps. For the whole phone use Eye Tracking (iPhone) or Camera Switches (Android) in the accessibility settings.
- Not a medical or safety device. Don't rely on "Talk" in an emergency.

## Third-party files

`vendor/`: MediaPipe Tasks Vision 0.10.21 and the Face Landmarker model, Google, Apache License 2.0 (<https://www.apache.org/licenses/LICENSE-2.0>); files renamed, source map comment removed. `fonts/`: Bagel Fat One and Rubik, SIL OFL.
