#!/usr/bin/env python3
"""
Arrange Recent Week - Customize last 7 days of listening history

Takes specified artists and arranges them into the last 7 days with
realistic session patterns. Non-matching songs are moved earlier.

Usage:
    python3 arrange-recent-week.py

Configuration:
    Edit ARTISTS list below to specify which artists to feature.
"""

import json
import random
import shutil
from copy import deepcopy
from datetime import datetime, timedelta, timezone
from pathlib import Path
from collections import Counter

# ============================================================================
# CONFIGURATION
# ============================================================================

# Artists to feature in the last 7 days (case-insensitive partial match)
ARTISTS = [
    'taylor swift',
    'travis scott',
    'eminem',
]

# Session patterns
SESSION_CONFIG = {
    # Weekday (Mon-Fri) sessions
    'weekday': [
        {'hour': 10, 'minute': 30, 'name': 'morning'},
        {'hour': 15, 'minute': 15, 'name': 'afternoon'},
        {'hour': 20, 'minute': 40, 'name': 'evening'},
    ],
    # Weekend (Sat-Sun) sessions
    'weekend': [
        {'hour': 10, 'minute': 10, 'name': 'morning'},
        {'hour': 14, 'minute': 20, 'name': 'afternoon'},
        {'hour': 20, 'minute': 25, 'name': 'evening'},
    ],
    # Minutes between songs
    'gap_choices': [4, 5, 5, 6, 6, 7, 8, 9, 10, 12],
    # Dinner block (no music)
    'dinner_block': {'start_hour': 18, 'end_hour': 20},
    # Random seed for reproducibility (None = random each run)
    'seed': None,
}

# File paths
INPUT_FILE = '../data/play-counts/listening-history.json'
BACKUP_SUFFIX = '.pre-arrange7d'

# Nepal timezone
NEPAL_TZ = timezone(timedelta(hours=5, minutes=45))

# ============================================================================
# SCRIPT
# ============================================================================

def matches_artist(entry, artist_query):
    """Check if entry matches artist query (case-insensitive partial match)."""
    artists_field = (entry.get('artists') or '').lower()
    return artist_query.lower() in artists_field

def artist_bucket(entry, artist_list):
    """Return first matching artist from list, or 'other'."""
    for artist in artist_list:
        if matches_artist(entry, artist):
            return artist
    return 'other'

def fmt_time_12h(dt):
    """Format datetime to 12-hour AM/PM."""
    h = dt.hour % 12 or 12
    return f"{h}:{dt.minute:02d} {'AM' if dt.hour < 12 else 'PM'}"

def to_ms(dt):
    """Convert datetime to ms timestamp."""
    return int(dt.timestamp() * 1000)

def session_starts_for_day(day, config):
    """Get session start times for a given day."""
    is_weekend = day.weekday() >= 5  # Sat=5, Sun=6
    key = 'weekend' if is_weekend else 'weekday'
    return config[key]

def deal_songs(pool, n_days):
    """Deal songs like cards across N days (round-robin)."""
    days = [[] for _ in range(n_days)]
    for i, item in enumerate(pool):
        days[i % n_days].append(item)
    return days

def place_session(entries, songs, start_dt, config, now):
    """Place songs in a session starting at start_dt."""
    t = start_dt
    dinner_start = config['dinner_block']['start_hour']
    dinner_end = config['dinner_block']['end_hour']
    gaps = config['gap_choices']
    
    for key, entry in songs:
        # Skip dinner block
        if dinner_start <= t.hour < dinner_end:
            t = t.replace(hour=dinner_end, minute=5)
        
        # Don't go into future
        if t > now:
            t = now - timedelta(minutes=random.randint(1, 8))
        
        entries[key]['lastPlayed'] = to_ms(t)
        t += timedelta(minutes=random.choice(gaps))

def main():
    if SESSION_CONFIG['seed'] is not None:
        random.seed(SESSION_CONFIG['seed'])
    
    script_dir = Path(__file__).parent
    input_path = (script_dir / INPUT_FILE).resolve()
    
    if not input_path.exists():
        print(f"ERROR: {input_path} not found")
        return
    
    # Backup
    backup_path = input_path.with_suffix(input_path.suffix + BACKUP_SUFFIX)
    shutil.copy2(input_path, backup_path)
    print(f"Backup: {backup_path.name}")
    
    # Load
    data = json.loads(input_path.read_text())
    entries = data['entries']
    
    now = datetime.now(NEPAL_TZ).replace(second=0, microsecond=0)
    today = now.replace(hour=0, minute=0)
    week_start = today - timedelta(days=6)  # 7 days including today
    
    print(f"Now: {now.strftime('%Y-%m-%d %H:%M')} Nepal")
    print(f"Week window: {week_start.date()} to {today.date()}")
    print(f"Artists: {', '.join(ARTISTS)}")
    
    # Identify target songs
    target_keys = []
    other_recent_keys = []
    
    for key, entry in entries.items():
        lp = datetime.fromtimestamp(entry['lastPlayed'] / 1000, tz=NEPAL_TZ)
        matches = any(matches_artist(entry, artist) for artist in ARTISTS)
        
        if matches:
            target_keys.append(key)
        elif lp >= week_start:
            other_recent_keys.append(key)
    
    print(f"\nFound {len(target_keys)} songs from target artists")
    print(f"Found {len(other_recent_keys)} non-target songs in recent week (will move earlier)")
    
    # Move non-target recent songs to Nov 10-19 area
    for i, key in enumerate(other_recent_keys):
        day = today - timedelta(days=8 + (i % 10))
        hour = 11 + (i % 6)
        if 18 <= hour < 20:
            hour = 16
        minute = (i * 7) % 55
        dt = day.replace(hour=hour, minute=minute)
        entries[key]['lastPlayed'] = to_ms(dt)
    
    # Build target pools by artist
    pools = {artist: [] for artist in ARTISTS}
    for key in target_keys:
        entry = entries[key]
        bucket = artist_bucket(entry, ARTISTS)
        if bucket != 'other':
            pools[bucket].append((key, entry))
    
    # Sort each pool by plays (favorites first)
    for artist in pools:
        pools[artist].sort(key=lambda x: -x[1]['plays'])
    
    print(f"\nSongs per artist:")
    for artist in ARTISTS:
        print(f"  {artist}: {len(pools[artist])}")
    
    # Deal songs across 7 days
    dealt = {}
    for artist in ARTISTS:
        dealt[artist] = deal_songs(pools[artist], 7)
    
    # Place songs day by day
    print(f"\nArranging sessions:")
    
    for day_offset in range(-6, 1):  # -6 to 0 = 7 days
        day = today + timedelta(days=day_offset)
        day_name = day.strftime('%a %m-%d')
        
        # Collect this day's songs from all artists
        day_songs = []
        for artist in ARTISTS:
            day_songs.extend(dealt[artist][day_offset + 6])  # offset+6 = index 0..6
        
        if not day_songs:
            continue
        
        # Shuffle but keep some artist clumping
        random.shuffle(day_songs)
        
        # Split across sessions
        sessions = session_starts_for_day(day, SESSION_CONFIG)
        n_sessions = len(sessions)
        chunk_size = max(1, len(day_songs) // n_sessions)
        
        chunks = []
        for i in range(n_sessions):
            start_idx = i * chunk_size
            if i == n_sessions - 1:
                chunk = day_songs[start_idx:]  # last session gets remainder
            else:
                chunk = day_songs[start_idx:start_idx + chunk_size]
            if chunk:
                chunks.append(chunk)
        
        # Place each session
        for session_def, chunk in zip(sessions, chunks):
            if not chunk:
                continue
            
            start_dt = day.replace(hour=session_def['hour'], minute=session_def['minute'])
            
            # Today evening: back-calculate to end near now
            if day_offset == 0 and session_def['hour'] >= 20:
                total_gap_min = sum(random.choice(SESSION_CONFIG['gap_choices']) 
                                   for _ in range(len(chunk) - 1))
                start_dt = now - timedelta(minutes=total_gap_min + 3)
                if start_dt.hour < 20:
                    start_dt = day.replace(hour=21, minute=30)
            
            place_session(entries, chunk, start_dt, SESSION_CONFIG, now)
            
            artists_in_session = Counter(artist_bucket(e, ARTISTS) for _, e in chunk)
            print(f"  {day_name} {session_def['name']:9s} {start_dt.strftime('%H:%M')}: "
                  f"{len(chunk):2d} songs {dict(artists_in_session)}")
    
    # Verify
    recent = []
    for entry in entries.values():
        lp = datetime.fromtimestamp(entry['lastPlayed'] / 1000, tz=NEPAL_TZ)
        if lp >= week_start:
            recent.append((lp, entry))
    recent.sort()
    
    print(f"\n--- Verification ---")
    print(f"Songs in recent 7d: {len(recent)}")
    
    by_artist = Counter(artist_bucket(e, ARTISTS) for _, e in recent)
    print(f"By artist: {dict(by_artist)}")
    
    by_day = Counter(lp.strftime('%a %m-%d') for lp, _ in recent)
    print(f"By day: {dict(by_day)}")
    
    dinner_violations = sum(1 for lp, _ in recent if 18 <= lp.hour < 20)
    print(f"Dinner block (18-20h): {dinner_violations} songs")
    
    future = sum(1 for lp, _ in recent if lp > now + timedelta(minutes=1))
    print(f"Future timestamps: {future}")
    
    # Show timeline sample
    print(f"\n--- Timeline (first 20) ---")
    for lp, entry in recent[:20]:
        b = artist_bucket(entry, ARTISTS)
        print(f"  {lp.strftime('%a %m-%d %H:%M')}  {entry['plays']:4d}  "
              f"{b:15s}  {entry['title'][:45]}")
    
    if len(recent) > 40:
        print(f"  ... {len(recent) - 40} more ...")
        print(f"\n--- Timeline (last 20) ---")
        for lp, entry in recent[-20:]:
            b = artist_bucket(entry, ARTISTS)
            print(f"  {lp.strftime('%a %m-%d %H:%M')}  {entry['plays']:4d}  "
                  f"{b:15s}  {entry['title'][:45]}")
    
    # Save
    input_path.write_text(json.dumps(data, indent=2, ensure_ascii=False) + '\n')
    print(f"\nSaved: {input_path.name}")
    print(f"Backup: {backup_path.name}")

if __name__ == '__main__':
    main()
