import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeQuiz, quizBreakdown, quizTopics, recordQuizAnswer } from '../src/music/mixed-quiz.ts';
import { semitoneIndex } from '../src/music/pitch.ts';

test('mixed rounds alternate requested topics and provide usable answer and audio data', () => {
  for (const level of ['common', 'full']) for (let seed = 0; seed < 5; seed++) {
    const questions = makeQuiz(quizTopics, 15, level, seed);
    assert.equal(new Set(questions.map(({ topic }) => topic)).size, quizTopics.length);
    for (const question of questions) {
      if (question.topic === 'fret') assert.equal(question.expected, String(semitoneIndex(question.note)));
      else assert.ok(question.options.some(({ id }) => id === question.expected));
      if (question.topic === 'interval') {
        const [a, b = a] = question.audio;
        assert.equal(Math.abs(semitoneIndex(a.pitch) - semitoneIndex(b.pitch)), Number(question.expected));
      }
    }
  }
});

test('stale or repeated submissions cannot affect the next question', () => {
  const questions = makeQuiz(['fret', 'interval'], 5, 'common', 0);
  let run = { index: 0, answers: {} };
  run = recordQuizAnswer(run, 0, questions[0], questions[0].expected, false);
  assert.equal(run.index, 1);
  assert.equal(recordQuizAnswer(run, 0, questions[0], null, false), run);
  run = recordQuizAnswer(run, 1, questions[1], null, true);
  assert.equal(run.index, 1);
  assert.equal(recordQuizAnswer(run, 1, questions[1], questions[1].expected, true), run);
  assert.deepEqual(quizBreakdown(questions, run), [
    { topic: 'fret', total: 3, correct: 1, missed: 2 },
    { topic: 'interval', total: 2, correct: 0, missed: 2 },
  ]);
});
