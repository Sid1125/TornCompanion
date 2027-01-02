import "fake-indexeddb/auto";
import {describe,it,expect} from "vitest";
import {DEFAULT_PROFILE,normalizeProfile,toggleKeep,toggleWatch,exportProfile,importProfile,MAX_WATCH,MAX_KEEP} from "../api/goal-profile";
import {readProfile,updateProfile} from "../shared/profile-store";
describe("private account profile",()=>{
 it("whitelists fields, bounds resource targets, IDs and list sizes, strips secret-shaped data",()=>{
  const raw={focus:"money",cashFloor:10000,apiKey:"SECRET1234567890",owner:99,revision:2,keepIds:[1,1,-1,"2",...Array.from({length:150},(_,i)=>i+10)],watch:[{id:1,buyBelow:10},{id:1,buyBelow:20},{id:2,buyBelow:-1},...Array.from({length:20},(_,i)=>({id:i+10,buyBelow:100,secret:"SECRET1234567890"}))]};
  const p=normalizeProfile(raw);expect(p).toMatchObject({focus:"money",cashFloor:10000,revision:2,watch:[{id:1,buyBelow:20},{id:2,buyBelow:undefined},...Array.from({length:6},(_,i)=>({id:i+10,buyBelow:100}))]});
  expect(p.keepIds.length).toBe(MAX_KEEP);expect(p.watch.length).toBe(MAX_WATCH);
  expect(JSON.stringify(p)).not.toContain("SECRET");expect(p.keepIds).not.toContain(-1);expect(normalizeProfile({focus:"attack",cashFloor:-5}).focus).toBe("balanced");
 });
 it("exports only explicit non-secret preferences; imports by format with existing revision",()=>{
  const p=normalizeProfile({focus:"training",training:"speed",keepIds:[2],watch:[{id:206,buyBelow:100000}],revision:9,apiKey:"SECRET",user:123});
  const exported=exportProfile(p);expect(exported).not.toMatch(/SECRET|revision|apiKey|owner|user/);
  expect(importProfile(exported,DEFAULT_PROFILE)).toMatchObject({...p,revision:0});expect(importProfile('{"apiKey":"SECRET"}',p)).toBeUndefined();
  expect(toggleKeep(toggleKeep(p,6),6)).toEqual(p);expect(toggleWatch(toggleWatch(p,7),7)).toEqual(p);
 });
 it("uses verified-owner storage isolation and optimistic revision even across concurrent saves",async()=>{
  const first=await readProfile(1801);expect(first).toEqual(DEFAULT_PROFILE);
  const [a,b]=await Promise.all([updateProfile(1801,{...first,focus:"training"},0),updateProfile(1801,{...first,focus:"money"},0)]);
  expect([a.ok,b.ok].filter(Boolean)).toHaveLength(1);expect((await readProfile(1801)).revision).toBe(1);
  expect(await readProfile(1802)).toEqual(DEFAULT_PROFILE);
  expect((await updateProfile(1801,{...a.profile,focus:"merits"},0)).ok).toBe(false);
  await expect(readProfile(0)).rejects.toThrow("Verified account");
 });
});
