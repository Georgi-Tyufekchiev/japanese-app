import { getGrammarSettings } from './db/grammarSettings';
import { getLearningAttempts } from './db/learningAttempts';
import { getLearningActivity, validLesson } from './learningActivity';
import { getLearningSessions } from './learningSessions';

/** This is an allowlisted export, independent of the app backup and sync payload. */
export async function buildLearningReport(now: Date = new Date()) {
  const [results, sessions, activity, { lesson }] = await Promise.all([
    getLearningAttempts(now),
    getLearningSessions(now),
    getLearningActivity(now),
    getGrammarSettings(),
  ]);
  const first = results.attempts.filter((a) => a.firstOfDay);
  const correct = first.filter((a) => a.correct).length;
  const { completed, abandoned } = sessions.totals;
  const times = sessions.timingEvents
    .map((e) => e.elapsedMs)
    .filter((t) => t > 0)
    .sort((a, b) => a - b);
  const middle = Math.floor(times.length / 2);
  const medianMs = times.length ? (times[middle] + times[Math.floor((times.length - 1) / 2)]) / 2 : null;
  return {
    format: 'kanjiapp-learning-report',
    version: 1,
    currentLesson: validLesson(lesson) ? lesson : null,
    ...results,
    summary: {
      firstAttempt: { correct, count: first.length, rate: first.length ? correct / first.length : null },
      activeStudyDays: new Set(first.map((a) => a.day)).size,
      medianAnswerMs: medianMs,
      timedAnswers: times.length,
      abandonmentRate: completed + abandoned ? abandoned / (completed + abandoned) : null,
    },
    measurement: {
      firstAttempt:
        'First grade per item and feature each local day. Grammar items represent patterns, not individual sentences.',
      timing:
        'Foreground time from prompt to submitted grade, including reveal and self-assessment. Median uses positive durations from up to 1000 recent answers.',
      sessions:
        'Up to 200 recent grammar, practice, writing and flashcard rounds. Abandonment counts exits before completion divided by completed plus abandoned rounds. Unfinished rounds are separate.',
    },
    activity,
    sessions,
    scope:
      'Graded history may include synced or restored answers. Activity and session timing stay on this device across restores and may cover a different history. Missing observations do not imply failure.',
  };
}
