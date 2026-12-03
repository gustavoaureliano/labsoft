
import os
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from local import local_url, seed_student_activity, seed_bulk_activity, selected_courses, ROOT
from showcase import APPLICANTS, COURSES, STUDENTS, TEACHERS, lessons_for


class SeedTests(unittest.TestCase):
    def test_fixtures(self):
        self.assertEqual(len(COURSES), 174)
        self.assertEqual(len(STUDENTS), 300)
        self.assertEqual(sum(len(lessons_for(c[0])) for c in COURSES), 1798)
        self.assertEqual(len({c[0] for c in COURSES}), len(COURSES))
        self.assertEqual(len({c[1] for c in COURSES}), len(COURSES))
        self.assertEqual(len(TEACHERS), 60)
        self.assertEqual(len(APPLICANTS), 24)
        self.assertEqual(sum(c[9] for c in COURSES), 158)
        self.assertEqual(sum(c[9] and c[8] == "0.00" for c in COURSES), 56)
        self.assertEqual(set(c[2] for c in COURSES), set(TEACHERS))
        self.assertFalse(set(STUDENTS) & set(TEACHERS))
        self.assertFalse(set(APPLICANTS) & (set(STUDENTS) | set(TEACHERS)))
        for key, _, teacher, cover, *_, published, audience in COURSES:
            self.assertIn(teacher, TEACHERS)
            path = ROOT / 'frontend/public' / (f'images/courses/{cover}' if cover.endswith('.webp') else cover)
            self.assertTrue(path.is_file(), path)
            if published:
                self.assertTrue(lessons_for(key))

    def test_database_guard(self):
        with patch.dict(os.environ, {'DATABASE_URL': 'postgresql://demo:demo@localhost:5432/aprovaai'}):
            self.assertEqual(local_url().database, 'aprovaai')
        with patch.dict(os.environ, {'DATABASE_URL': 'postgresql://demo:demo@remote:5432/aprovaai'}):
            with self.assertRaises(RuntimeError):
                local_url()

    def test_activity_rerun(self):
        state = {'subs': [], 'history': [], 'favorites': [], 'ratings': [], 'questions': [], 'playlists': [], 'progress': {}}
        writes = []
        def request(service, method, path, headers, **kwargs):
            data = kwargs.get('json', {})
            target = path.split('/')[-1]
            if method == 'GET':
                if path == '/api/subscriptions/me': return {'items': state['subs']}
                for suffix, name in [('history', 'history'), ('favorites', 'favorites'), ('ratings', 'ratings'), ('questions/me', 'questions'), ('playlists', 'playlists')]:
                    if path.endswith('/' + suffix): return state[name]
                if path.endswith('/playback'):
                    pos = state['progress'].get(path.split('/')[-2], 0)
                    return {'media_id': 'media', 'duration_seconds': 8, 'position_seconds': pos, 'completed': pos == 8}
            writes.append((method, path))
            if service == 'subscription': state['subs'].append({'course_id': data['course_id'], 'status': 'active'})
            elif '/history/' in path: state['history'].append({'lesson_id': target})
            elif '/favorites/' in path: state['favorites'].append({'lesson_id': target})
            elif '/ratings/' in path: state['ratings'].append({'target_id': target, **data})
            elif path.endswith('/progress'): state['progress'][path.split('/')[-2]] = data['position_seconds']
            elif path == '/api/questions':
                row = {'id': str(len(state['questions'])), 'status': 'pending', **data}
                state['questions'].append(row)
                return row
            elif path.endswith('/answer'): state['questions'][int(path.split('/')[-2])]['status'] = 'answered'
            elif path == '/api/library/playlists':
                row = {'id': 'playlist', 'lesson_ids': [], **data}
                state['playlists'].append(row)
                return row
            elif path.endswith('/lessons'): state['playlists'][0]['lesson_ids'] = data['lesson_ids']
            else: raise AssertionError(path)
            return {}
        courses = [('course1', ['lesson1'], {}), ('course2', ['lesson2'], {})]
        seed_student_activity(request, {}, courses, 0)
        self.assertEqual(len(state['subs']), 2)
        self.assertEqual(len(state['questions']), 2)
        self.assertEqual(len(state['playlists']), 1)
        self.assertEqual(len(state['progress']), 2)
        writes.clear()
        seed_student_activity(request, {}, courses, 0)
        self.assertEqual(writes, [])


    def test_distribution(self):
        pool = list(range(56))
        seen = set()
        for index in range(300):
            selected = selected_courses(pool, index, 3 + index % 4)
            self.assertEqual(len(selected), len(set(selected)))
            seen.update(selected)
        self.assertEqual(seen, set(pool))
        self.assertEqual(selected_courses([], 10), [])

    def test_bulk_activity_rerun(self):
        state = dict(subs={}, plan=None, history=set(), favorites=set(), ratings={},
                     questions=[], playlists=[], progress={}, notes={}, comments={},
                     certificates=set(), reports=set())
        writes = []
        def request(service, method, path, headers, **kwargs):
            data = kwargs.get('json', {})
            parts = path.split('/')
            target = parts[-1]
            if method == 'GET':
                if path == '/api/subscriptions/me':
                    return {'user_id': 'student', 'complete_plan': state['plan'], 'items': [{'course_id': k, 'status': v} for k, v in state['subs'].items()]}
                if path.endswith('/history'): return [{'lesson_id': k} for k in state['history']]
                if path.endswith('/favorites'): return [{'lesson_id': k} for k in state['favorites']]
                if path.endswith('/ratings'): return [{'target_type': k[0], 'target_id': k[1]} for k in state['ratings']]
                if path.endswith('/questions/me'): return state['questions']
                if path.endswith('/playlists'): return state['playlists']
                if path.endswith('/certificates'): return [{'course_id': k} for k in state['certificates']]
                if '/reports/my/' in path: return {'reported': target in state['reports']}
                if target == 'playback':
                    pos = state['progress'].get(parts[-2], 0)
                    return {'media_id': 'media', 'duration_seconds': 8, 'position_seconds': pos, 'completed': pos == 8}
                if target == 'note': return {'content': state['notes'].get(parts[-2], '')}
                if target == 'comments': return state['comments'].get(parts[-2], [])
            writes.append((method, path))
            if service == 'checkout':
                if data['plan'] == 'monthly': state['plan'] = {'status': 'active'}
                else: state['subs'][data['course_id']] = 'active'
                return {'status': 'ok'}
            if service == 'subscription': state['subs'][data['course_id']] = 'active'
            elif '/history/' in path: state['history'].add(target)
            elif '/favorites/' in path: state['favorites'].add(target)
            elif '/ratings/' in path: state['ratings'][(data['target_type'], target)] = data['stars']
            elif target == 'progress': state['progress'][parts[-2]] = data['position_seconds']
            elif target == 'note': state['notes'][parts[-2]] = data['content']
            elif target == 'comments': state['comments'].setdefault(parts[-2], []).append({'author_id': 'student', **data})
            elif path == '/api/questions':
                row = {'id': str(len(state['questions'])), 'status': 'pending', **data}
                state['questions'].append(row)
                return row
            elif target == 'answer': state['questions'][int(parts[-2])]['status'] = 'answered'
            elif target == 'certificate': state['certificates'].add(parts[-2])
            elif target == 'reports': state['reports'].add(data['item_id'])
            elif path == '/api/library/playlists':
                row = {'id': str(len(state['playlists'])), 'lesson_ids': [], **data}
                state['playlists'].append(row)
                return row
            elif target == 'lessons': state['playlists'][int(parts[-2])]['lesson_ids'] = data['lesson_ids']
            else: raise AssertionError(path)
            return {}
        free = [(f'free{i}', [f'f{i}l{j}' for j in range(4)], {}) for i in range(6)]
        paid = [('paid1', ['p1l0', 'p1l1'], {})]
        seed_bulk_activity(request, {}, free, paid, 0)
        self.assertEqual(len(state['subs']), 4)
        self.assertEqual(len(state['certificates']), 1)
        self.assertEqual(len(state['reports']), 1)
        self.assertEqual(len(state['questions']), 4)
        self.assertEqual(len(state['notes']), 4)
        self.assertEqual(len(state['comments']), 4)
        self.assertEqual(len(state['playlists']), 2)
        self.assertEqual(state['plan']['status'], 'active')
        writes.clear()
        seed_bulk_activity(request, {}, free, paid, 0)
        self.assertEqual(writes, [])


if __name__ == '__main__':
    unittest.main()
