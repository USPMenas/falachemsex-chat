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
  ])('marca "%s" como urgência médica', (text) => {
    expect(detectUrgency(text)).toEqual({ urgent: true, category: 'medical' });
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
  ])('não marca a pergunta informativa "%s"', (text) => {
    expect(detectUrgency(text).urgent).toBe(false);
  });
});
