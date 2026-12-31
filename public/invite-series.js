import {SERIES_LENGTHS, normalizeSeriesLength} from './series-rules.js';

// Shared by Play and Friends. A waiting room already has its own fixed rules.
export function inviteSeriesField(doc,t,{name,value,room,busy,onChange}){
 const field=doc.createElement('fieldset');
 field.className='invite-series';
 const legend=doc.createElement('legend');
 legend.textContent=t('Tur sayısı');
 field.append(legend);
 if(room){
  const length=doc.createElement('strong');
  length.textContent=t(normalizeSeriesLength(room.seriesLength,1)+' tur');
  field.append(length);
  return field;
 }
 const choices=doc.createElement('div');
 choices.className='invite-round-options';
 for(const rounds of SERIES_LENGTHS){
  const option=doc.createElement('label'),input=doc.createElement('input'),caption=doc.createElement('span');
  input.type='radio';input.name=name;input.value=String(rounds);
  input.checked=rounds===value;input.disabled=busy;
  input.onchange=()=>{if(input.checked&&!input.disabled)onChange(rounds)};
  caption.textContent=t(rounds+' tur');
  option.append(input,caption);choices.append(option);
 }
 field.append(choices);
 return field;
}
