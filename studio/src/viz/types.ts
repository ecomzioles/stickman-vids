// Script the night architectural renderer plays. Times are seconds.
export type VizFocus = 'hook' | 'street' | 'sceptic' | 'cutaway' | 'payoff' | 'end';

export interface VizPhrase {
  text: string;
  start: number;
  end: number;
  focus: VizFocus;
  sfx?: string;
}

export interface VizProps {
  id: string;
  title: string;
  series: string;
  place: string;
  part: number;
  /** Total length, including the end card. */
  duration: number;
  phrases: VizPhrase[];
  /** Static-file name of the mixed master, under public/. Empty renders silent. */
  audio?: string;
  endCard: boolean;
}

export const vizDefaults: VizProps = {
  id: 'hf-sample',
  title: 'THE SALT WELL',
  series: 'THE SALT WELL',
  place: "CROW'S CREEK",
  part: 1,
  duration: 8,
  endCard: true,
  phrases: [
    { text: 'He is filling his own cellar with water.', start: 0.1, end: 3.2, focus: 'hook', sfx: 'hose' },
  ],
};
