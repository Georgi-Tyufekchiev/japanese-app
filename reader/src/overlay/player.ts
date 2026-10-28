/** The video the overlay sits on, as the site adapter gives it: the popup pauses it and plays it again. */
export interface PlayerControls {
  paused(): boolean;
  pause(): void;
  play(): void;
}

let current: PlayerControls | null = null;

export const setPlayer = (controls: PlayerControls | null) => {
  current = controls;
};

export const player = () => current;
