/**
 * The pieces `npm run tatoeba:link` writes its links from: the phone's breakdown with the corrections the phone makes to
 * it (`correctedPieces`, services/db/songWords.ts), without the words `contextMeaning` calls doubtful (they count neither
 * as a word nor as unknown). Runs under Jest (the app's TypeScript). A change to these corrections bumps LINK_RULES
 * (etl/tatoebaLinks.js), so that links made by the old ones are made again.
 */
const { correctedPieces: phonePieces } = require('../../../services/db/songWords');
const { contextMeaning } = require('../../../utils/songContext');

/** `breakdowns` from `breakDownTexts`; the pieces to link, per line. */
async function correctedPieces(breakdowns) {
  const lines = await phonePieces(breakdowns);
  return lines.map((pieces) => pieces.filter((piece, i) => !(piece.kind === 'word' && contextMeaning(pieces, i)?.doubt)));
}

module.exports = { correctedPieces };
