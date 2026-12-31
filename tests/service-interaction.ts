import {expect} from "@playwright/test";
import {sessionTest as test} from "./portal-fixtures";
import {startingSessions} from "./legacy-sessions";
import {snapshot,rejectTechnicalEscalation,rejectClosed,rejectInvalid} from "./interaction-service.mjs";

const agent=process.env.INTERACTION_AGENT==="support"?"support":"customer_service";
const title="Connected customer service transitions and audit history "+agent;
startingSessions.set(title,agent);
test(title,async({page})=>{
  test.setTimeout(90000);
  const manager="22222222-2222-4222-8222-222222222222";
  const initial={status:"new",manager:null,replies:[],events:[]};
  expect(await snapshot()).toEqual(initial);
  await rejectInvalid();
  expect(await snapshot()).toEqual(initial);
  await page.goto(agent==="support"?"/support/requests":"/customer-service/requests");
  await expect(page.getByText("Agent ticket",{exact:true}).first()).toBeVisible();
  await expect(page.getByText("Other agent ticket",{exact:true})).toHaveCount(0);
  const status=page.locator("#request-20000000-0000-4000-8000-000000000001");
  await expect(status).toHaveValue("new");
  await expect(status.locator('option[value=resolved]')).toBeDisabled();
  await status.selectOption("in-progress");
  await expect.poll(snapshot).toEqual({...initial,status:"in-progress",events:["status"]});
  await expect(status).toHaveValue("in-progress");
  const input=page.locator('textarea[name=reply]');
  await input.fill("xx");
  await page.getByRole("button",{name:"إضافة الرد"}).click();
  expect(await input.evaluate(x=>x.matches(":invalid"))).toBe(true);
  expect((await snapshot()).replies).toHaveLength(0);
  await input.fill("Registry reply");
  await page.getByRole("button",{name:"إضافة الرد"}).click();
  await expect.poll(snapshot).toEqual({status:"in-progress",manager:null,replies:["Registry reply"],events:["status","reply"]});
  await expect(input).toHaveValue("");
  await page.reload();
  expect((await snapshot()).replies).toEqual(["Registry reply"]);
  await expect(page.getByText("Registry reply",{exact:true})).toHaveCount(1);
  await expect(page.getByText("Registry reply",{exact:true})).toBeVisible();
  const target=page.locator("select[name=manager]");
  if(agent==="support"){
    await expect(target).toHaveCount(0);
    await rejectTechnicalEscalation();
  }else{
  await expect(target.locator("option")).toHaveCount(2);
  await target.selectOption(manager);
  await page.getByRole("button",{name:"تصعيد الطلب"}).click();
  await expect.poll(snapshot).toEqual({status:"in-progress",manager,replies:["Registry reply"],events:["status","reply","escalated"]});
  await expect(target).toHaveCount(0);
  }
  await status.selectOption("resolved");
  await expect.poll(snapshot).toEqual({status:"resolved",manager:agent==="support"?null:manager,replies:["Registry reply"],events:agent==="support"?["status","reply","status"]:["status","reply","escalated","status"]});
  await rejectClosed();
  await page.reload();
  await expect(status).toHaveCount(1);
  await expect(status).toHaveValue("resolved");
  await expect(input).toHaveCount(0);
  await expect(page.getByText("Registry reply",{exact:true})).toHaveCount(1);
});
