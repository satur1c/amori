import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const source = await readFile(new URL('../www/finance.js',import.meta.url),'utf8');

function startFinance(initial) {
  let index = 0;
  const context = vm.createContext({
    state:{shopping:[],...initial},
    day:()=> '2026-12-14',
    routineDate:date=>[date.getFullYear(),date.getMonth()+1,date.getDate()].map(value=>String(value).padStart(2,'0')).join('-'),
    plannerDateValid:value=>typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value),
    id:()=> 'test-'+ ++index,
    save:()=>true,
    render:()=>{},
    notice:()=>{},
  });
  vm.runInContext(source,context);
  return script => vm.runInContext(script,context);
}

test('migrating an old ledger preserves its balance and its unpaid operations',()=>{
  const run = startFinance({balance:1500,currency:'€',transactions:[
    {title:'Расход',amount:'100',kind:'expense',date:'2026-12-13',paid:true},
    {title:'План',amount:'50',kind:'expense',date:'2026-12-20'},
  ]});
  assert.equal(run('financeBalance()'),150000);
  assert.equal(run('financeProjection(30).balance'),145000);
  assert.equal(run('financeRows().find(row=>row.title==="План").paid'),false);
});

test('the forecast counts a planned debt payment and only the remaining amount at the deadline',()=>{
  const run = startFinance({
    finance:{version:1,currency:'RUB',openings:{RUB:1000000},budgets:{},
      debts:[{id:'debt',title:'Долг',direction:'owed',principal:500000,currency:'RUB',due:'2026-12-25'}]},
    transactions:[
      {id:'paid',debtId:'debt',kind:'expense',amount:2000,paid:true,date:'2026-12-13',currencyCode:'RUB'},
      {id:'planned',debtId:'debt',kind:'expense',amount:1000,paid:false,date:'2026-12-23',currencyCode:'RUB'},
    ],
  });
  assert.equal(run('financeBalance()'),800000);
  assert.equal(run('financeProjection().expense'),300000);
  assert.equal(run('financeProjection().balance'),500000);
});

test('posting a monthly operation adds only one payment and preserves its day across short months',()=>{
  const run = startFinance({
    finance:{version:1,currency:'RUB',openings:{RUB:1000000},budgets:{},debts:[]},
    transactions:[{id:'rent',title:'Аренда',amount:1000,kind:'expense',paid:false,
      date:'2026-12-31',repeat:'monthly',anchorDay:31,currencyCode:'RUB'}],
  });
  run('financePost(state.transactions[0])');
  assert.equal(run('financeBalance()'),900000);
  assert.equal(run('state.transactions.find(row=>!row.paid).date'),'2027-01-31');
  assert.equal(run('financeProjection(90).events.map(event=>event.date).join(",")'),'2027-01-31,2027-02-28');
});

test('receipt line totals are parsed in integer minor units',()=>{
  const run = startFinance({transactions:[]});
  assert.equal(run('financeItemTotal("Хлеб — 65,00\\nМолоко — 92,50")'),15750);
  assert.equal(run('financeItemTotal("Хлеб — 65,00\\nМолоко без цены")'),null);
});
