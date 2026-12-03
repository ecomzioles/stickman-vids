#!/usr/bin/env python3
"""Continuous production. No assistant in the loop.

The dashboard toggle settings.factory.continuous (and settings.continuous) is the
only switch. While it is on, this process fills a buffer of posting slots and
then waits. systemd restarts it on crash and on boot. Quota and API errors back off.
"""
import datetime, json, os, subprocess, sys, time
from zoneinfo import ZoneInfo

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
sys.path.insert(0, HERE)
import run as factory  # gateway, slots, logging

LON = ZoneInfo('Europe/London')
IDLE = 45
BACKOFF_CAP = 30 * 60


def buffer_state(conf, days):
    slots = conf.get('slotsLocal') or (conf.get('factory') or {}).get('slotsLocal') or factory.DEFAULTS['slotsLocal']
    if not isinstance(slots, list) or not slots:
        slots = ['13:15', '18:15', '21:15']
    now = datetime.datetime.now(LON)
    horizon = now + datetime.timedelta(days=max(1, days))
    queued = []
    for v in conf.get('vault') or []:
        if v.get('status') != 'scheduled' or not v.get('slotAt'):
            continue
        try:
            at = datetime.datetime.fromtimestamp(float(v['slotAt']) / 1000, LON)
        except (TypeError, ValueError, OSError):
            continue
        if now < at <= horizon:
            queued.append(v)
    target = max(2, int(days) * len(slots))
    return {'slots': slots, 'queued': len(queued), 'target': target, 'last': queued[-1]['id'] if queued else None}


def report(status, extra):
    data = {'continuous': {'status': status, 'heartbeat': int(time.time() * 1000), **extra}}
    try:
        factory.gw('put', docs=[{'collection': 'health', 'id': 'factory', 'merge': True, 'data': data}])
    except Exception as e:
        factory.say('heartbeat failed', e)


def main():
    backoff = 20
    factory.say('continuous production supervisor up')
    while True:
        try:
            conf = factory.gw('config')
        except Exception as e:
            factory.say('config failed', e)
            report('backing-off', {'running': True, 'lastError': f'config: {e}'[:240], 'buffer': None})
            time.sleep(min(BACKOFF_CAP, backoff))
            backoff = min(BACKOFF_CAP, backoff * 2)
            continue
        fac = conf.get('factory') or {}
        cont = fac.get('continuous') or conf.get('continuous') or {}
        enabled = bool(cont.get('enabled'))
        days = int(cont.get('bufferDays') or 2)
        if not enabled:
            report('stopped', {'running': False, 'bufferDays': days, 'lastError': ''})
            factory.say('continuous production is off')
            time.sleep(IDLE)
            backoff = 20
            continue
        state = buffer_state(conf, days)
        if state['queued'] >= state['target']:
            report('running', {
                'running': True, 'buffer': state['queued'], 'bufferTarget': state['target'],
                'bufferDays': days, 'lastEpisode': state['last'], 'lastError': '',
            })
            factory.say(f"buffer full ({state['queued']}/{state['target']})")
            time.sleep(90)
            backoff = 20
            continue
        need = min(2, state['target'] - state['queued'])
        if need % 2:
            need += 1
        report('running', {
            'running': True, 'buffer': state['queued'], 'bufferTarget': state['target'],
            'bufferDays': days, 'lastEpisode': state['last'], 'lastError': '', 'making': need,
        })
        factory.say(f"buffer {state['queued']}/{state['target']}, making {need}")
        env = {**os.environ, 'CONTINUOUS': '1', 'FACTORY_BUFFER_DAYS': str(days), 'FACTORY_ENGINE': os.environ.get('FACTORY_ENGINE', 'viz')}
        proc = subprocess.run([sys.executable, '-u', os.path.join(HERE, 'run.py'), f'--count={need}', '--force'], cwd=ROOT, env=env)
        if proc.returncode == 0:
            backoff = 20
            time.sleep(5)
            continue
        err = f'factory exit {proc.returncode}'
        factory.say('backing off:', err)
        report('backing-off', {
            'running': True, 'buffer': state['queued'], 'bufferTarget': state['target'],
            'bufferDays': days, 'lastError': err, 'lastEpisode': state['last'],
        })
        time.sleep(min(BACKOFF_CAP, backoff))
        backoff = min(BACKOFF_CAP, max(30, backoff * 2))


if __name__ == '__main__':
    try:
        main()
    except KeyboardInterrupt:
        report('stopped', {'running': False, 'lastError': ''})
        sys.exit(0)
