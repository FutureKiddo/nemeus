import { setAudioModeAsync, useAudioPlayer } from 'expo-audio';
import { useEffect } from 'react';

/** Plays the same alert sound used for the rest-end notification, ducking any music the
 * headphones are playing so the countdown is actually audible over it. */
export function useCountdownSound() {
  const player = useAudioPlayer(require('../../assets/sounds/rest_done.mp3'));

  useEffect(() => {
    // `playsInSilentMode` is documented to default to `true`, but leaving it unset here was
    // observed to only play while the ringer is in "sound" mode — silent/vibrate suppressed it
    // exactly as the docs describe for `false`. Setting it explicitly is the fix.
    setAudioModeAsync({
      interruptionMode: 'duckOthers',
      playsInSilentMode: true,
      shouldPlayInBackground: true,
    }).catch(() => {});
  }, []);

  return () => {
    try {
      player.seekTo(0);
      player.play();
    } catch (err) {
      console.warn('Failed to play countdown sound', err);
    }
  };
}
