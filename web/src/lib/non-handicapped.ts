export const NON_HANDICAPPED_DISPLAY_HI = 10;

export function isNonHandicappedVisitor(params: {
  isVisitor: boolean;
  nonHandicapped: boolean;
}): boolean {
  return params.isVisitor && params.nonHandicapped;
}

export function displayHandicapForSheet(params: {
  handicapIndex: number | null;
  playingHandicapYellow: number | null;
  playingHandicapRed: number | null;
  nonHandicapped: boolean;
}): {
  handicapIndex: number | null;
  playingHandicapYellow: number | null;
  playingHandicapRed: number | null;
} {
  if (params.nonHandicapped && params.handicapIndex == null) {
    return {
      handicapIndex: NON_HANDICAPPED_DISPLAY_HI,
      playingHandicapYellow: null,
      playingHandicapRed: null,
    };
  }
  return {
    handicapIndex: params.handicapIndex,
    playingHandicapYellow: params.playingHandicapYellow,
    playingHandicapRed: params.playingHandicapRed,
  };
}
