import { test, expect } from "@playwright/test";

test("reminder settings do not prompt an ordinary browser tab on load", async ({page})=>{
  await page.goto("/reminders");
  await expect(page.getByRole("heading",{name:"Personal reminders"})).toBeVisible();
  await expect(page.getByText(/On iPhone, open Recovery Atlas in Safari/)).toBeVisible();
  await expect(page.getByRole("button",{name:"Enable notifications on this device"})).toHaveCount(0);
});
test("registration is opt-in and a reminder can be scheduled, cancelled and disabled",async({page,browserName})=>{
  test.skip(browserName!=="chromium","Permission and subscription are mocked in Chromium.");
  await page.addInitScript(()=>{
    Object.defineProperty(navigator,"standalone",{value:true, configurable:true});
    Object.defineProperty(window,"Notification",{configurable:true,value:{requestPermission:async()=>{sessionStorage.setItem("permission-asked","yes");return "granted";}}});
    const sub={endpoint:"https://web.push.apple.com/fixture-endpoint",unsubscribe:async()=>true};
    const reg={pushManager:{getSubscription:async()=>null,subscribe:async()=>sub}};
    Object.defineProperty(navigator,"serviceWorker",{configurable:true,value:{register:async()=>reg,ready:Promise.resolve(reg)}});
  });
  const actions:string[]=[];
  await page.route("**/api/reminders",async route=>{
   if(route.request().method()==="GET")return route.fulfill({json:{enabled:true,publicKey:"YWFh"}});
   const data=route.request().postDataJSON();actions.push(data.action);expect(data.owner.length).toBeGreaterThan(31);
   expect(Object.keys(data).every(k=>["action","owner","endpoint","due"].includes(k))).toBeTruthy();
   return route.fulfill({json:{accepted:true,scheduled:true,cancelled:true}});
  });
  await page.goto("/reminders");
  await expect(page.getByRole("button",{name:"Enable notifications on this device"})).toBeVisible();
  expect(await page.evaluate(()=>sessionStorage.getItem("permission-asked"))).toBeNull();
  await page.getByRole("button",{name:"Enable notifications on this device"}).click();
  await page.getByRole("button",{name:"Send test notification"}).click();
  await expect(page.getByRole("status")).toContainText("Apple accepted");
  await page.getByRole("button",{name:"Schedule reminder"}).click();
  await expect(page.getByRole("status")).toHaveText("Reminder scheduled.");
  await page.getByRole("button",{name:"Cancel pending reminder"}).click();
  await expect(page.getByRole("status")).toContainText("cancelled");
  await page.getByRole("button",{name:"Turn off notifications"}).click();
  await expect(page.getByRole("button",{name:"Enable notifications on this device"})).toBeVisible();
  expect(actions).toEqual(["test","save","cancel","cancel"]);
});
