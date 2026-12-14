import {beforeEach,it,expect} from 'vitest';
import {mount} from '@vue/test-utils';
import {createPinia,setActivePinia} from 'pinia';
import {ref} from 'vue';
import UserSettings from './UserPreferenceSettings.vue';
import TranslationSettings from './TranslationSettings.vue';
import PreferenceSettings from './PreferenceSettings.vue';
import {settingsSessionKey} from './settings-session';
import {useUserPreferences,sidebarGroups} from '../../core/settings/user-preferences.store';
beforeEach(()=>{localStorage.clear();setActivePinia(createPinia());});
it('groups translations, history, sidebar expansion and tabs without changing active preferences before save',async()=>{
 const active=useUserPreferences(),draft=ref(active.snapshot()),busy=ref(false);
 const page=mount(UserSettings,{global:{provide:{[settingsSessionKey as symbol]:{draft,busy,register:()=>()=>{}}},stubs:{TranslationSettings:true,PreferenceSettings:true}}});
 try{
  expect(page.findComponent(TranslationSettings).exists()).toBe(true);expect(page.getComponent(PreferenceSettings).props('onlyHistory')).toBe(true);
  const choices=page.findAll('input[type=checkbox]').filter(input=>input.attributes('value'));
  expect(choices.map(input=>input.attributes('value'))).toEqual([...sidebarGroups]);
  const restore=page.get('[data-testid=show-restore-tab]');await restore.setValue(true);expect(draft.value.showRestore).toBe(true);expect(active.snapshot().showRestore).toBe(false);
  await restore.setValue(false);expect(draft.value.showRestore).toBe(false);
  await choices[2]!.setValue(true);expect(draft.value.autoExpandGroups).toEqual(['branches','tags']);expect(active.autoExpandGroups).toEqual(['branches']);
  await choices[0]!.setValue(false);expect(draft.value.autoExpandGroups).toEqual(['tags']);
  await page.get('[data-testid=show-navigation-tabs]').setValue(false);expect(draft.value.showTabs).toBe(false);expect(page.get('[data-testid=show-restore-tab]').attributes('disabled')).toBeDefined();expect(active.snapshot().showTabs).toBe(true);
  await page.get('[data-testid=show-navigation-tabs]').setValue(true);expect(restore.attributes('disabled')).toBeUndefined();expect(draft.value.showRestore).toBe(false);
 }finally{page.unmount();}
});
