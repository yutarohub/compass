type Choice = "YES" | "NO" | "NEUTRAL";

export type MockQuestAnswer = {
  pairId: string;
  userId: string;
  questionId: string;
  choice: Choice;
  memo: string | null;
  veto: boolean;
};

const questAnswerStore = new Map<string, MockQuestAnswer>();
const agreementTextStore = new Map<string, string | null>();

function qKey(pairId: string, userId: string, questionId: string) {
  return `${pairId}:${userId}:${questionId}`;
}

function aKey(pairId: string, questionId: string) {
  return `${pairId}:${questionId}`;
}

export function getMockQuestAnswer(pairId: string, userId: string, questionId: string) {
  return questAnswerStore.get(qKey(pairId, userId, questionId)) ?? null;
}

export function setMockQuestAnswer(answer: MockQuestAnswer) {
  questAnswerStore.set(qKey(answer.pairId, answer.userId, answer.questionId), answer);
}

export function getMockAgreementText(pairId: string, questionId: string) {
  return agreementTextStore.get(aKey(pairId, questionId)) ?? null;
}

export function setMockAgreementText(pairId: string, questionId: string, text: string | null) {
  agreementTextStore.set(aKey(pairId, questionId), text);
}

