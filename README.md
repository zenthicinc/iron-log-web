# Iron Log

A gym tracker that runs as a home screen app on iPhone. It works offline and keeps all data on the phone.

**Open it:** https://zenthicinc.github.io/iron-log-web/

## Put it on your iPhone

1. Open the link above in Safari.
2. Tap the Share button.
3. Tap **Add to Home Screen**, then **Add**.

## What it does

- Plans for every day of the week, with drag to reorder and share codes to swap plans with friends.
- Live workouts set by set: big weight and rep controls, rest timer, records and a summary at the end.
- 125 exercises with muscle maps, plus your own exercises.
- Progress charts for every lift and your body weight.

## Build

```
npm install
npm run dev      # local server
npm run build    # production build in dist/
```

`tools/` holds the scripts that turn the 3D muscle renders into the images in `public/body`, and make the icons and splash screens.

## Credits

The muscle models are made from [BodyParts3D](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/), © The Database Center for Life Science, licensed under [CC BY-SA 2.1 Japan](https://creativecommons.org/licenses/by-sa/2.1/jp/deed.en). The muscle images in `public/body` are shared under the same license.

Icons from [Lucide](https://lucide.dev) (ISC license).
