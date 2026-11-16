import { detectUrgency } from './urgencyDetection';

describe('detectUrgency', () => {
  it.each([
    'Meu amigo não está respondendo. O que faço?',
    'ele nao acorda',
    'Ela parou de respirar',
    'está respirando muito devagar',
    'teve uma convulsão',
    'os lábios estão azulados',
    'Ele desmaiou depois do G',
    'acho que ele está tendo uma overdose',
    'sinto dor no peito forte',
    "my friend took G and won't wake up",
    "he's not breathing",
    'his lips are turning blue',
    'I have chest pain after using coke',
    'mi amigo tomó G y no despierta',
    'tiene los labios morados',
    'creo que está teniendo una sobredosis',
  ])('marca "%s" como urgência médica', (text) => {
    expect(detectUrgency(text)).toEqual({ urgent: true, category: 'medical' });
  });

  it.each([
    'I want to kill myself',
    "I don't want to live anymore",
    'quiero matarme',
    'ya no quiero seguir viviendo',
  ])('marca "%s" (inglês) como urgência emocional', (text) => {
    expect(detectUrgency(text)).toEqual({ urgent: true, category: 'emotional' });
  });

  it('marca sofrimento emocional grave para mostrar o CVV', () => {
    expect(detectUrgency('estou pensando em tirar minha vida')).toEqual({
      urgent: true,
      category: 'emotional',
    });
  });

  it.each([
    'Quais são os sinais de uma overdose?',
    'Misturar álcool com GHB é perigoso?',
    'Como funciona a prevenção combinada?',
    'Is it dangerous to mix alcohol and GHB?',
    'he is breathing fine now',
    '¿Es peligroso mezclar alcohol con GHB?',
    '¿Qué es una sobredosis?',
  ])('não marca a pergunta informativa "%s"', (text) => {
    expect(detectUrgency(text).urgent).toBe(false);
  });
});
