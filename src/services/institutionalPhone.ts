// Códigos nacionais brasileiros: relação oficial da Anatel (referência documentada na D8.2).
export const BRAZIL_DDDS = '11 12 13 14 15 16 17 18 19 21 22 24 27 28 31 32 33 34 35 37 38 41 42 43 44 45 46 47 48 49 51 53 54 55 61 62 63 64 65 66 67 68 69 71 73 74 75 77 79 81 82 83 84 85 86 87 88 89 91 92 93 94 95 96 97 98 99'.split(' ');
export function normalizeBrazilPhone(value:string):string {
  if(!value.trim())return '';
  if(!/^[+\d\s().-]+$/.test(value))throw Error('Informe apenas o DDD e o número do WhatsApp.');
  let digits=value.replace(/\D/g,'');
  if((digits.length===12||digits.length===13)&&digits.startsWith('55'))digits=digits.slice(2);
  if(!BRAZIL_DDDS.includes(digits.slice(0,2)))throw Error('Informe um DDD brasileiro válido.');
  if(!/^\d{2}(9\d{8}|[2-5]\d{7})$/.test(digits))throw Error('Confira o número: use o DDD e os nove dígitos do celular ou oito dígitos do telefone fixo.');
  return '55'+digits;
}
export function phoneInput(value:string):string {
  if(!/^[+\d\s().-]*$/.test(value))return value;
  let digits=value.replace(/\D/g,'');
  if((digits.length===12||digits.length===13)&&digits.startsWith('55'))digits=digits.slice(2);
  if(digits.length>11)return value;
  if(digits.length<=2)return digits.length?'('+digits: '';
  const number=digits.slice(2),split=number.length>8?5:4;
  return `(${digits.slice(0,2)}) ${number.slice(0,split)}${number.length>split?'-'+number.slice(split):''}`;
}
export function whatsappContact(value:string):string|null {
  try {const phone=normalizeBrazilPhone(value);return phone?'https://wa.me/'+phone:null;} catch {return null;}
}
