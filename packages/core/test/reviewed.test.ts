import { describe, expect, it } from 'vitest';
import { doubledWord, itsForItIs, repeatedAcrossComma } from '../src/rules/mechanics.js';
import { capitalisationRule, dialectRule, variantRule } from '../src/rules/consistency.js';

// Cases from hand review of edited text: each line is a real slip that must be found, or a correct text that
// must not be flagged.
describe('reviewed cases', () => {
  it('a graded scale is not a repetition (very mild, mild, moderate)', () => {
    expect(repeatedAcrossComma('scores indicate very mild, mild, moderate, and severe dementia').length).toBe(0);
    expect(repeatedAcrossComma('the results of the, the study').length).toBe(1);
    expect(repeatedAcrossComma('wound healing time, time to return to work').length).toBe(0);
    expect(repeatedAcrossComma('pregnant patients, patients treated using other techniques').length).toBe(0);
  });
  it('finds doubled words, not words that repeat on purpose', () => {
    expect(doubledWord('they want to to carefully examine').length).toBe(1);
    expect(doubledWord('Australian and and Canadian scientists').length).toBe(1);
    expect(doubledWord('what it is is clear; he had had enough; that that was').length).toBe(0);
    expect(doubledWord('the subspecies Pan troglodytes troglodytes').length).toBe(0);
  });
  it("finds it's for its before a noun, not it is", () => {
    expect(itsForItIs("If Enceladus flipped, it's current face should show").length).toBe(1);
    expect(itsForItIs("it's important to note; it's been long; it's raining today").length).toBe(0);
  });
  it('never capitalises an ordinary word because a name uses it (wood / Wood, science / Science)', () => {
    const t = 'pieces of wood. Dr Wood said. Dr Wood agreed. Dr Wood left. Science reported. Science agreed. Science said. science-fiction';
    expect(capitalisationRule(t).filter((f) => f.suggestions[0][0] === f.suggestions[0][0].toUpperCase()).length).toBe(0);
  });
  it('keeps the spelling of names in another variety (Defense Advanced Research Projects Agency)', () => {
    expect(dialectRule('a grant from the Defense Advanced Research Projects Agency', 'uk').length).toBe(0);
  });
  it('an open compound before a preposition is a noun phrase (an area of low density at the pole)', () => {
    expect(variantRule('low-density foam. low-density gel. an area of low density at the south pole').length).toBe(0);
  });
});
