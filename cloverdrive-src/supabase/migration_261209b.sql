-- 261209b: 새 과목 범죄와사회(교양, 화 목 10:30~11:45), 새 그룹 kumcbang(오서준 KUMC 알림방)
-- SQL Editor에서 한 번 실행. 여러 번 실행해도 괜찮아요. 그룹 이름은 아래 update로 언제든 바꿀 수 있어요.
insert into public.subjects (id, name, category, aliases, slots, typical_duration_min)
values ('crime-society', '범죄와사회', '교양', array['범사', '범죄와 사회'],
  '[{"weekday": 2, "start": "10:30", "end": "11:45"}, {"weekday": 4, "start": "10:30", "end": "11:45"}]'::jsonb, 75)
on conflict (id) do nothing;

insert into public.groups (id, name) values ('kumcbang', 'KUMC 알림방')
on conflict (id) do nothing;
-- 이름 바꾸기 예: update public.groups set name = '새 이름' where id = 'kumcbang';  (사이트 config/app.ts GROUPS도 같이)
