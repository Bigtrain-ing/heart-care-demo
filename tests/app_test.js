// 보고서의 앱 구성(목표 진행, if-then 상황 연습, 사례, 7일과 30일 기록 요약, 건강기록 공유, 위험 때 연습 항목 다시 보여 주기) 시험.
// OpenRouter 호출은 가짜 응답으로 바꿔서 네트워크와 키 없이 돈다.
// 실행: NODE_PATH=<playwright가 있는 node_modules> node tests/app_test.js
const path = require('path');
const { chromium } = require('playwright');

const PAGE = 'file:///' + path.resolve(__dirname, '..', 'index.html').split('\\').join('/');
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const FAKE_KEY = 'sk-or-v1-test0000000000000000000000000000';

let failed = 0;
function check(name, ok, detail) {
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || !detail ? '' : '  :: ' + detail));
  if (!ok) failed++;
}

(async () => {
  const browser = await chromium.launch({ executablePath: CHROME });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });

  const requests = [];
  const statusQueue = [];
  let nextFinish = 'stop';
  let hold = null; // 값이 있으면 응답을 그 약속이 풀릴 때까지 붙잡아 둔다(대기 중 키 지우기 시험용)
  await page.route('https://openrouter.ai/**', async (route) => {
    requests.push(route.request().postData() || '');
    if (hold) await hold;
    const status = statusQueue.length ? statusQueue.shift() : 200;
    if (status !== 200) return route.fulfill({ status, contentType: 'application/json', body: '{"error":{"message":"x"}}' });
    const finish = nextFinish;
    nextFinish = 'stop';
    return route.fulfill({
      status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ choices: [{ finish_reason: finish, message: { role: 'assistant', content: '체중을 재 보세요.' } }] }),
    });
  });

  const fresh = async () => { await page.goto(PAGE); await page.evaluate(() => localStorage.clear()); await page.reload(); };
  const text = sel => page.textContent(sel);
  const plus = async (n) => { for (let i = 0; i < n; i++) await page.click('[aria-label="0.1킬로그램 늘리기"]'); };
  const minus = async (n) => { for (let i = 0; i < n; i++) await page.click('[aria-label="0.1킬로그램 줄이기"]'); };
  const practice = id => page.evaluate(id => PRACTICE.find(p => p.id === id), id);

  await fresh();

  // 1. 탭 5개(Neon 검토 반영: 6개는 고령 환자에게 좁음). 건강기록 공유는 홈 카드에서 연다.
  const tabs = (await page.locator('.tab').allTextContents()).map(s => s.replace('!', '').trim());
  check('탭 5개', JSON.stringify(tabs) === JSON.stringify(['홈', 'AI 상담', '연습', '복약', '의료진']), JSON.stringify(tabs));
  await page.click('[data-tab="practice"]');
  check('연습 탭 열림', await page.isVisible('#page-practice'));
  await page.click('[data-tab="home"]');
  await page.click('#btnOpenShare');
  check('홈 카드로 공유 화면 열림', await page.isVisible('#page-share'));
  await page.click('#btnShareBack');
  check('공유 화면에서 홈으로', await page.isVisible('#page-home'));

  // 2. 목표 진행 표시와 개인 목표 입력. 체중 목표는 매일 재기(위험 기준과 겹치지 않게).
  check('체중 재기 처음 7일 중 6일(오늘 기록 전)', (await text('#goalWeightCount')).includes('7일 중 6일'), await text('#goalWeightCount'));
  check('걷기 목표 처음 3일, 목표 5일', /3일.*목표 5일/.test(await text('#goalWalkCount')), await text('#goalWalkCount'));
  await page.click('#btnWalkToday');
  check('오늘 걸었어요 누르면 4일', /4일.*목표 5일/.test(await text('#goalWalkCount')), await text('#goalWalkCount'));
  check('오늘 걸었어요 눌림 표시', (await page.getAttribute('#btnWalkToday', 'aria-pressed')) === 'true');
  await plus(11);
  check('체중이 늘어도 체중 재기 목표는 그대로', (await text('#goalWeightCount')).includes('7일 중 6일'), await text('#goalWeightCount'));
  check('목표 점에 경고색 없음', (await page.locator('#goalCard .dots i.off').count()) === 0);
  await minus(11);
  await page.click('#btnSaveWeight');
  check('체중을 기록하면 7일 중 7일', (await text('#goalWeightCount')).includes('7일 중 7일'), await text('#goalWeightCount'));
  await page.click('#btnEditGoals');
  check('목표 입력 창 열림', await page.isVisible('#goalSheet'));
  await page.click('#walkMinSel button[data-v="30"]');
  await page.click('#walkDaysSel button[data-v="4"]');
  await page.fill('#personalGoalInput', '손주 졸업식 가기');
  await page.click('#btnSaveGoals');
  check('목표 입력 창 닫힘', !(await page.isVisible('#goalSheet')));
  check('걷기 목표 문장 바뀜', (await text('#goalWalkText')).includes('하루 30분') && (await text('#goalWalkText')).includes('일주일에 4일'), await text('#goalWalkText'));
  check('걷기 진행도 새 목표 기준', /4일.*목표 4일/.test(await text('#goalWalkCount')), await text('#goalWalkCount'));
  check('나만의 목표 표시', (await text('#goalPersonal')).includes('손주 졸업식 가기'));
  check('목표 진행에 칭찬 문구 없음', !/잘하셨|훌륭|대단/.test(await text('#goalCard')));

  // 3. 7일과 30일 기록 요약
  await fresh();
  const row = async (sel, key) => page.evaluate(([sel, key]) => {
    const r = [...document.querySelectorAll(sel + ' .srow')].find(e => e.querySelector('.k').textContent === key);
    return r ? r.querySelector('.v').textContent : null;
  }, [sel, key]);
  await page.click('#btnSummary7');
  check('요약 창 열림', await page.isVisible('#summarySheet'));
  check('요약 입력률 7일 중 6일(86%)', (await row('#summaryBody', '기록한 날(앱 입력률)')) === '7일 중 6일 (86%)', await row('#summaryBody', '기록한 날(앱 입력률)'));
  check('요약 체중 변화는 퇴원 때 기준', (await row('#summaryBody', '체중 변화(퇴원 때보다)')) === '62.2kg에서 62.4kg (+0.2kg)', await row('#summaryBody', '체중 변화(퇴원 때보다)'));
  check('요약 상황 연습 8회, 75%', (await row('#summaryBody', '상황 연습')) === '8회, 정답률 75%');
  check('요약에 가상 기록 안내', (await text('#summaryBody')).includes('가상'));
  await page.click('#summarySheet [data-span="30"]');
  check('30일 요약은 23일 뒤에 열림', (await text('#summaryBody')).includes('23일 뒤'), await text('#summaryBody'));
  await page.click('#summarySheet .sheet-close');
  await page.click('#btnSaveWeight');
  for (const s of ['다리와 발 부종', '숨참', '밤 기침과 답답함']) await page.click(`.symptom[data-symptom="${s}"] button:not(.yes)`); // 세 가지를 다 골라야 제출된다
  await page.click('#btnSubmitSymptoms');
  await page.click('#btnSummary7');
  check('체중과 증상을 기록하면 입력률 7일 중 7일', (await row('#summaryBody', '기록한 날(앱 입력률)')) === '7일 중 7일 (100%)', await row('#summaryBody', '기록한 날(앱 입력률)'));
  check('요약과 홈의 체중 재기 목표가 같음', (await row('#summaryBody', '체중 재기 목표')) === (await text('#goalWeightCount')));
  await page.click('#summarySheet .sheet-close');

  // 4. if-then 상황 연습
  await page.click('[data-tab="practice"]');
  check('연습 처음 8회, 정답률 75%', (await text('#practiceStats')).includes('8회') && (await text('#practiceStats')).includes('75%'), await text('#practiceStats'));
  check('상황 7개', (await page.locator('.pitem').count()) === 7);
  const w = await practice('weight');
  await page.click('.pitem[data-pid="weight"]');
  check('연습 창 열림', await page.isVisible('#practiceSheet'));
  check('연습 창 제목', (await text('#pTitle')) === w.title, await text('#pTitle'));
  check('보기 3개', (await page.locator('#practiceSheet .popt').count()) === 3);
  await page.click(`#practiceSheet .popt:has-text("${w.options[0]}")`);
  check('정답이면 맞아요 설명', (await text('#pFeedback')).includes('맞아요'), await text('#pFeedback'));
  check('답한 뒤 보기 잠김', (await page.locator('#practiceSheet .popt:disabled').count()) === 3);
  check('정답 뒤 9회, 정답률 78%', (await text('#practiceStats')).includes('9회') && (await text('#practiceStats')).includes('78%'), await text('#practiceStats'));
  await page.click('#practiceSheet .sheet-close');
  const e = await practice('eatout');
  await page.click('.pitem[data-pid="eatout"]');
  await page.click(`#practiceSheet .popt:has-text("${e.options[1]}")`);
  check('오답이면 오답 설명', (await text('#pFeedback')).includes(e.wrong), await text('#pFeedback'));
  check('오답 뒤 10회, 정답률 70%', (await text('#practiceStats')).includes('10회') && (await text('#practiceStats')).includes('70%'), await text('#practiceStats'));
  await page.click('#practiceSheet .sheet-close');

  // 5. 사례 콘텐츠
  check('사례 3개', (await page.locator('.case').count()) === 3);
  check('사례마다 가상 사례 표시', (await page.locator('.case:has-text("가상 사례")').count()) === 3);

  // 6. 위험 신호 때 연습한 대처 다시 보여 주기
  await fresh();
  check('기준 아님이면 연습 안내 없음', !(await text('#riskBanner')).includes('연습한 대처'));
  await page.click('.symptom[data-symptom="숨참"] button.yes');
  const night = await practice('night');
  let rb = await text('#riskBanner');
  check('숨참이면 밤 숨참 연습 안내', rb.includes('연습한 대처') && rb.includes(night.title), rb);
  for (const s of ['다리와 발 부종', '밤 기침과 답답함']) await page.click(`.symptom[data-symptom="${s}"] button:not(.yes)`);
  await page.click('#btnSubmitSymptoms');
  const toastText = await text('#toast');
  check('위험할 때 증상 제출 안내는 의료진 탭으로 알리라고 함', toastText.includes('의료진 탭') && !toastText.includes('전달돼요'), toastText);
  await page.click('[data-tab="nurse"]');
  await page.click('#riskBanner button[data-pid="night"]');
  check('연습 다시 보기로 같은 문항 열림', (await page.isVisible('#practiceSheet')) && (await text('#pTitle')) === night.title);
  await page.click('#practiceSheet .sheet-close');
  await page.click('[data-tab="home"]');
  await plus(11);
  rb = await text('#riskBanner');
  check('체중과 숨참이 함께면 연습 안내 2개', rb.includes(w.title) && rb.includes(night.title), rb);
  await page.click('.symptom[data-symptom="숨참"] button:not(.yes)');
  rb = await text('#riskBanner');
  check('체중만이면 체중 연습 안내 하나', rb.includes(w.title) && !rb.includes(night.title), rb);
  await minus(11);

  // 6-1. 담당 간호사에게 알림이 가는 기준 3가지
  const nr = await text('#nurseRuleRows');
  check('기준 3줄', (await page.locator('#nurseRuleRows .srow').count()) === 3);
  check('기준 안내는 간호사에게 자동 알림이 가도록 설정했다고 말함', (await page.evaluate(() => NURSE_RULE.note)).includes('알림을 보내도록 설정했어요'));
  check('스피로노락톤은 아침 약', await page.evaluate(() => {
    const b = document.querySelector('[data-med^="스피로노락톤"]');
    return b.dataset.med === '스피로노락톤 아침' && b.textContent.includes('오전 8:00') && buildContext().includes('스피로노락톤 아침 8시');
  }));
  check('처음에는 3일 증가 +0.2kg, 해당 없음', nr.includes('+0.2kg') && !nr.includes('(해당)'), nr);
  await plus(20); // 64.4kg: 3일 전(62.5)보다는 1.9kg이지만 어제(62.2)보다 2.2kg
  check('하루 사이 2kg 넘게 늘어도 3일 기준 해당', (await text('#nurseRuleRows')).includes('+2.2kg (해당)'), await text('#nurseRuleRows'));
  check('경고 문장도 같은 2.2kg', (await text('#riskBanner')).includes('최근 3일 동안 체중이 2.2kg 늘었어요'), await text('#riskBanner'));
  check('그래프 강조는 가장 가벼웠던 날부터(2점)', await page.evaluate(() => document.querySelector('#weightGraph .alert-seg').getAttribute('points').trim().split(' ').length) === 2);
  await minus(20);

  // 7. 건강기록 공유 화면(돌봄제공자용 문장)
  await page.click('.symptom[data-symptom="숨참"] button.yes');
  await page.click('#btnOpenShare');
  let sr = await text('#shareRisk');
  check('공유 화면도 같은 위험 판정', sr.includes('위험 신호') && sr.includes('숨참'), sr);
  check('공유 화면 문장은 돌봄제공자용', sr.includes('복순 님') && !sr.includes('권해요'), sr);
  check('공유 화면에 같은 목표 진행', (await text('#shareGoals')).includes(await page.textContent('#goalWeightCount')), await text('#shareGoals'));
  check('공유 화면에 기록 요약', (await text('#shareSummary')).includes('기록한 날'));
  await page.click('[data-tab="nurse"]');
  await page.click('#btnCallNurse');
  await page.click('[data-tab="home"]');
  await page.click('#btnOpenShare');
  sr = await text('#shareRisk');
  check('알린 뒤 공유 화면은 전달 문장', sr.includes('알렸어요'), sr);
  check('알림 횟수가 요약에 반영', (await row('#shareSummary', '간호사에게 알림')) === '1회', await row('#shareSummary', '간호사에게 알림'));
  const chip = (await page.locator('.cheer-chip').nth(1).textContent()).trim();
  await page.click('.cheer-chip >> nth=1');
  await page.click('#btnSendCheer');
  await page.click('#btnShareBack');
  check('보낸 응원이 홈에 보임', (await text('#cheerText')).includes(chip), await text('#cheerText'));
  check('보낸 응원은 방금 표시', (await text('#cheerFrom')).includes('방금'));

  // 8. AI 상담: 목표와 연습 기록을 함께 보냄, 일시 오류는 한 번 다시 물음
  await page.evaluate(k => { localStorage.setItem(KEY_STORE, k); renderMode(); }, FAKE_KEY);
  await page.click('[data-tab="chat"]');
  statusQueue.push(500);
  const before = requests.length;
  await page.evaluate(() => ask('물은 얼마나 마셔요?'));
  await page.waitForFunction(() => !document.getElementById('typing') && document.querySelectorAll('.msg.bot').length >= 2);
  check('500이면 한 번 다시 물음', requests.length - before === 2, String(requests.length - before));
  check('다시 물어 받은 답 표시', (await page.locator('.msg.bot').last().textContent()).includes('체중을 재 보세요'));
  const sys = JSON.parse(requests[requests.length - 1]).messages[0].content;
  check('지시문에 나의 목표', sys.includes('나의 목표'), sys.slice(-600));
  check('지시문에 상황 연습 기록', sys.includes('상황 연습'));
  check('지시문에 건강기록 공유', sys.includes('건강기록 공유'));
  const reqBody = JSON.parse(requests[requests.length - 1]);
  // OpenRouter의 Sonnet 5.5는 생각을 끌 수 없고, 기본값으로 두면 생각이 답 길이 한도를 먹어 답이 잘린다(12-08 실측).
  check('생각은 낮춤(effort low)', reqBody.reasoning && reqBody.reasoning.effort === 'low', JSON.stringify(reqBody.reasoning));
  check('답 길이 한도 1000', reqBody.max_tokens === 1000, String(reqBody.max_tokens));
  nextFinish = 'length';
  await page.evaluate(() => ask('저염식은 어떻게 해요?'));
  await page.waitForFunction(() => !document.getElementById('typing') && /끝까지 받지 못했어요/.test(document.querySelector('#chatArea').textContent));
  check('답이 한도에 걸려 잘리면 안내', true);
  statusQueue.push(401);
  const before2 = requests.length;
  await page.evaluate(() => ask('운동해도 돼요?'));
  await page.waitForFunction(() => /키가 맞지 않아요/.test(document.querySelector('#chatArea').textContent));
  check('401이면 다시 묻지 않음', requests.length - before2 === 1, String(requests.length - before2));

  // 10. 답을 기다리는 중에 키를 지우면 상담창이 바로 풀리고, 늦게 온 답과 다시 묻기는 버린다(Neon 코드 검토)
  let release;
  hold = new Promise(r => { release = r; });
  const botsBefore = await page.locator('.msg.bot').count();
  const reqBefore = requests.length;
  await page.evaluate(() => { ask('밤에 기침이 나요'); }); // 답을 기다리지 않고 바로 돌아온다
  await page.waitForSelector('#typing');
  await page.evaluate(() => { openSettings(); clearKey(); closeSettings(); });
  check('키를 지우면 입력 중 표시 사라짐', (await page.locator('#typing').count()) === 0);
  check('키를 지우면 보내기 단추 풀림', !(await page.isDisabled('#btnSend')));
  release(); hold = null;
  await page.waitForTimeout(600);
  check('지운 뒤 늦게 온 답은 표시 안 함', (await page.locator('.msg.bot').count()) === botsBefore, String((await page.locator('.msg.bot').count()) - botsBefore));
  await page.evaluate(k => { localStorage.setItem(KEY_STORE, k); renderMode(); }, FAKE_KEY);
  statusQueue.push(500);
  const reqBefore2 = requests.length;
  await page.evaluate(() => { ask('물 마셔도 돼요?'); });
  for (let i = 0; i < 100 && requests.length === reqBefore2; i++) await page.waitForTimeout(20);
  await page.waitForTimeout(150); // 500을 받고 다시 묻기 전 800ms를 기다리는 사이
  await page.evaluate(() => clearKey());
  await page.waitForTimeout(1500);
  check('다시 묻기 전에 키를 지우면 다시 묻지 않음', requests.length - reqBefore2 === 1, String(requests.length - reqBefore2));
  check('첫 요청은 나갔음', requests.length - reqBefore === 2, String(requests.length - reqBefore));

  // 11. 증상을 모두 고르지 않으면 제출 안 됨, 새 위험이 생기면 이전 전송 상자를 숨김
  await fresh();
  await page.click('#btnSubmitSymptoms');
  check('증상 미선택이면 제출 안 됨', (await text('#todayCount')).includes('3개 중 0개'), await text('#todayCount'));
  check('증상 미선택 안내', (await text('#toast')).includes('세 가지'), await text('#toast'));
  await page.click('.symptom[data-symptom="숨참"] button.yes');
  await page.click('[data-tab="nurse"]');
  await page.click('#btnCallNurse');
  check('알린 뒤 전송 상자 보임', await page.isVisible('#sentBox'));
  check('전송 상자에 응답 시간 밖 119 안내', (await text('#sentBox')).includes('119'), await text('#sentBox'));
  await page.click('[data-tab="home"]');
  await page.click('.symptom[data-symptom="다리와 발 부종"] button.yes');
  await page.click('[data-tab="nurse"]');
  check('새 위험이 생기면 이전 전송 상자 숨김', !(await page.isVisible('#sentBox')));

  // 12. 안전 문구 맞추기
  const canned = await page.evaluate(() => CANNED);
  check('시연용 운동 답에 119', canned['운동해도 되나요?'].includes('119'));
  check('시연용 운동 답에 평지 걷기 유지', canned['운동해도 되나요?'].includes('평지 걷기'));
  check('시연용 부종 답에 있음 표시 안내', canned['아침에 다리가 좀 부었어요'].includes('있음'));
  check('시연용 약 답은 몰아 먹지 않기', canned['약을 깜빡하고 안 먹었어요'].includes('몰아'));
  check('지시문의 미복약 기준이 이틀 연속', (await page.evaluate(() => SYSTEM_PROMPT)).includes('이틀 연속'));

  // 13. 창 초점, Esc 닫기, 알림 띠는 창 위
  await page.click('[data-tab="home"]');
  await page.click('#btnSummary7');
  check('창을 열면 초점이 창 안으로', await page.evaluate(() => document.getElementById('summarySheet').contains(document.activeElement)));
  await page.keyboard.press('Escape');
  check('Esc로 창 닫힘', !(await page.isVisible('#summarySheet')));
  check('닫으면 연 단추로 초점 복귀', await page.evaluate(() => document.activeElement && document.activeElement.id === 'btnSummary7'));
  await page.evaluate(() => openPractice('weight'));
  await page.evaluate(() => answerPractice(0));
  await page.click('#btnNextPractice');
  check('다음 상황에서 초점이 문항 제목으로', await page.evaluate(() => document.activeElement && document.activeElement.id === 'pTitle'));
  await page.keyboard.press('Escape');
  const z = await page.evaluate(() => [getComputedStyle(document.getElementById('toast')).zIndex, getComputedStyle(document.getElementById('sheet')).zIndex].map(Number));
  check('알림 띠가 창보다 위', z[0] > z[1], JSON.stringify(z));
  check('의료진 배지는 낭독에서 빠짐', (await page.getAttribute('#nurseBadge', 'aria-hidden')) === 'true');
  check('키 상태 문구는 낭독됨', (await page.getAttribute('#keyState', 'aria-live')) === 'polite');
  check('증상 단추 묶음에 이름', (await page.locator('.symptom .seg[role="group"][aria-label]').count()) === 3);

  // 14. 입력 경계
  await page.evaluate(() => { openGoals(); document.getElementById('personalGoalInput').value = '가'.repeat(60); saveGoals(); });
  check('나만의 목표는 40자까지', (await page.evaluate(() => goals.personal.length)) === 40);
  await page.evaluate(() => changeWeight(-100));
  check('체중은 30kg 아래로 안 내려감', (await page.evaluate(() => weight)) >= 30);

  await browser.close();
  console.log(failed ? `\n${failed}건 실패` : '\n모두 통과');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
