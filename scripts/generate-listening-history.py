#!/usr/bin/env python3
"""
Generate Realistic Music Listening History

This script assigns realistic historical playback dates and times to songs
in listening-history.json, respecting daily routines, seasonal patterns,
and natural listening behavior.

Usage:
    python3 generate-listening-history.py

Configuration:
    Edit the CONFIGURATION section below to customize behavior.
"""

import json
import random
import shutil
from datetime import datetime, timedelta
from pathlib import Path
from typing import List, Dict, Tuple, Optional
from collections import defaultdict, Counter

# ============================================================================
# CONFIGURATION - Customize these settings
# ============================================================================

CONFIG = {
    # File paths
    'input_file': '../data/play-counts/listening-history.json',
    'backup_suffix': '.backup',
    
    # Date range (Nepal timezone: UTC+5:45)
    'start_date': '2024-01-01',  # YYYY-MM-DD
    'end_date': 'today',  # 'today' or YYYY-MM-DD
    'timezone_offset': '+05:45',
    
    # Weekday schedule (Monday-Friday)
    'weekday_sessions': {
        'morning': {'start': '10:00', 'end': '13:00', 'weight': 0.7},
        'afternoon': {'start': '15:00', 'end': '18:00', 'weight': 0.8},
        'evening': {'start': '20:00', 'end': '23:00', 'weight': 0.3},
    },
    
    # Weekend schedule (Saturday-Sunday)
    'weekend_sessions': {
        'early_morning': {'start': '08:00', 'end': '10:00', 'weight': 0.4},
        'morning': {'start': '10:00', 'end': '13:00', 'weight': 0.8},
        'afternoon': {'start': '14:00', 'end': '18:00', 'weight': 0.9},
        'evening': {'start': '20:00', 'end': '23:30', 'weight': 0.6},
        'late_night': {'start': '23:30', 'end': '01:30', 'weight': 0.2},
    },
    
    # Seasonal dinner blocking (Nepal seasons)
    'seasonal_dinner': {
        # Winter: Nov-Feb
        'winter_months': [11, 12, 1, 2],
        'winter_block': {'start': '18:00', 'end': '20:00'},
        # Summer: Mar-Oct
        'summer_block': {'start': '20:00', 'end': '22:00'},
    },
    
    # Session configuration
    'session_sizes': {
        'weekday_morning': (2, 5),
        'weekday_afternoon': (3, 8),
        'weekday_evening': (1, 4),
        'weekend': (3, 12),
        'short': (1, 2),  # occasional short sessions
    },
    
    # Gap between songs (minutes)
    'song_gaps': {
        'min': 5,
        'typical_max': 15,
        'occasional_long': [20, 30, 45, 60, 90, 120],
        'long_gap_probability': 0.15,
    },
    
    # Listening frequency
    'listening_days': {
        'weekday_probability': 0.70,  # 70% of weekdays have listening
        'weekend_probability': 0.85,  # 85% of weekends have listening
        'sessions_per_day': (1, 3),  # min, max sessions per day
    },
    
    # Song duration estimation (since not in data)
    'default_duration_minutes': {
        'min': 3.0,
        'max': 5.5,
        'mean': 4.0,
    },
    
    # Artist preferences (for realistic mixing)
    'artist_preferences': {
        'taylor_swift_boost': 2.0,  # Taylor Swift 2x more likely
        'same_artist_continuation': 0.4,  # 40% chance to pick same artist
        'same_album_continuation': 0.2,  # 20% chance same album (if known)
        'discovery_mode': 0.15,  # 15% chance pick artist not heard recently
    },
    
    # Play count randomization
    'play_counts': {
        'enabled': True,  # Set to False to preserve existing play counts
        'taylor_swift_range': (100, 200),  # Taylor Swift songs
        'default_range': (1, 10),  # All other artists
    },
    
    # Album/Song release dates (to prevent songs appearing before release)
    'release_dates': {
        # Format: 'keyword in title': 'YYYY-MM-DD HH:MM' (time optional, defaults to midnight)
        # Taylor Swift - The Tortured Poets Department (April 19, 2024, midnight release)
        'fortnight': '2024-04-19 00:00',
        'tortured poets': '2024-04-19 00:00',
        'down bad': '2024-04-19 00:00',
        'so long, london': '2024-04-19 00:00',
        'but daddy i love him': '2024-04-19 00:00',
        'fresh out the slammer': '2024-04-19 00:00',
        "who's afraid of little old me": '2024-04-19 00:00',
        'i can do it with a broken heart': '2024-04-19 00:00',
        'smallest man': '2024-04-19 00:00',
        'manuscript': '2024-04-19 00:00',
        'florida!!!': '2024-04-19 00:00',
        'guilty as sin': '2024-04-19 00:00',
        "who's afraid": '2024-04-19 00:00',
        'thank you aimee': '2024-04-19 00:00',
        'my boy only breaks': '2024-04-19 00:00',
        'prophecy': '2024-04-19 00:00',
        'cassandra': '2024-04-19 00:00',
        'peter': '2024-04-19 00:00',
        'the bolter': '2024-04-19 00:00',
        'robin': '2024-04-19 00:00',
        'the alchemy': '2024-04-19 00:00',
        'clara bow': '2024-04-19 00:00',
        'the black dog': '2024-04-19 00:00',
        'imgonnagetyouback': '2024-04-19 00:00',
        'loml': '2024-04-19 00:00',
        'i can fix him': '2024-04-19 00:00',
        'chloe or sam': '2024-04-19 00:00',
        'how did it end': '2024-04-19 00:00',
        'so high school': '2024-04-19 00:00',
        # Add other known recent releases here
    },
    
    # Instant listening for new releases (die-hard fan behavior)
    'instant_listening': {
        'enabled': True,
        'artists': ['taylor swift'],  # Artists to apply instant listening
        'hours_after_release': (1, 3),  # Listen within 1-3 hours of release
        'first_listen_songs': (3, 8),  # Play 3-8 songs immediately on release
    },
    
    # Special events (occasional exceptions)
    'special_events': {
        'midnight_session_probability': 0.05,
        'early_morning_probability': 0.08,
        'lunch_break_probability': 0.10,
        'post_dinner_probability': 0.12,
        'marathon_session_probability': 0.05,  # 10+ songs
    },
    
    # Validation
    'validation': {
        'min_gap_minutes': 5,
        'max_gap_hours': 6,
        'check_overlaps': True,
        'verify_chronological': True,
    },
}

# ============================================================================
# Core Logic - Generally no need to modify below this line
# ============================================================================

class ListeningHistoryGenerator:
    def __init__(self, config: dict):
        self.config = config
        self.songs: List[Dict] = []
        self.output_records: List[Dict] = []
        self.start_date: datetime = None
        self.end_date: datetime = None
        
    def load_data(self, filepath: str) -> None:
        """Load existing listening history."""
        path = Path(filepath)
        if not path.exists():
            raise FileNotFoundError(f"Input file not found: {filepath}")
        
        with open(path, 'r', encoding='utf-8') as f:
            data = json.load(f)
        
        self.songs = list(data['entries'].values())
        print(f"Loaded {len(self.songs)} songs")
        
        # Analyze artist distribution
        artists = Counter(s.get('artists', 'Unknown') for s in self.songs)
        print(f"Artists: {len(artists)}")
        print(f"Top 5: {artists.most_common(5)}")
        
    def parse_dates(self) -> None:
        """Parse start and end dates."""
        self.start_date = datetime.strptime(self.config['start_date'], '%Y-%m-%d')
        
        if self.config['end_date'] == 'today':
            self.end_date = datetime.now()
        else:
            self.end_date = datetime.strptime(self.config['end_date'], '%Y-%m-%d')
        
        print(f"Date range: {self.start_date.date()} to {self.end_date.date()}")
        print(f"Days: {(self.end_date - self.start_date).days}")
        
    def estimate_duration(self, song: Dict) -> float:
        """Estimate song duration in minutes (normal distribution)."""
        cfg = self.config['default_duration_minutes']
        # Use normal distribution centered on mean, clamped to min/max
        duration = random.gauss(cfg['mean'], 0.8)
        return max(cfg['min'], min(cfg['max'], duration))
    
    def randomize_play_count(self, song: Dict) -> int:
        """Randomize play count based on artist."""
        if not self.config['play_counts']['enabled']:
            return song.get('plays', 1)
        
        artist = song.get('artists', '').lower()
        cfg = self.config['play_counts']
        
        if 'taylor swift' in artist:
            min_plays, max_plays = cfg['taylor_swift_range']
        else:
            min_plays, max_plays = cfg['default_range']
        
        return random.randint(min_plays, max_plays)
    
    def get_song_release_date(self, song: Dict) -> Optional[datetime]:
        """Get release date for a song if known."""
        title_lower = song.get('title', '').lower()
        release_dates = self.config.get('release_dates', {})
        
        for keyword, date_str in release_dates.items():
            if keyword.lower() in title_lower:
                try:
                    # Try with time first
                    if ' ' in date_str:
                        return datetime.strptime(date_str, '%Y-%m-%d %H:%M')
                    else:
                        return datetime.strptime(date_str, '%Y-%m-%d')
                except:
                    continue
        
        return None
    
    def is_instant_listen_artist(self, song: Dict) -> bool:
        """Check if artist should trigger instant listening on release."""
        if not self.config.get('instant_listening', {}).get('enabled', False):
            return False
        
        artist_lower = song.get('artists', '').lower()
        instant_artists = self.config.get('instant_listening', {}).get('artists', [])
        
        return any(artist.lower() in artist_lower for artist in instant_artists)
    
    def should_prioritize_for_instant_listen(self, song: Dict) -> bool:
        """Check if song should be played immediately after release."""
        if not self.is_instant_listen_artist(song):
            return False
        
        release_date = self.get_song_release_date(song)
        return release_date is not None
    
    def can_play_on_date(self, song: Dict, date: datetime) -> bool:
        """Check if song can be played on given date (after release)."""
        release_date = self.get_song_release_date(song)
        if release_date is None:
            return True  # No release date constraint
        return date >= release_date
    
    def is_winter(self, date: datetime) -> bool:
        """Check if date is in winter season."""
        return date.month in self.config['seasonal_dinner']['winter_months']
    
    def get_dinner_block(self, date: datetime) -> Tuple[int, int]:
        """Get dinner time block for date (hour_start, hour_end)."""
        cfg = self.config['seasonal_dinner']
        if self.is_winter(date):
            block = cfg['winter_block']
        else:
            block = cfg['summer_block']
        
        start_h = int(block['start'].split(':')[0])
        end_h = int(block['end'].split(':')[0])
        return (start_h, end_h)
    
    def is_blocked_time(self, dt: datetime) -> bool:
        """Check if datetime falls in seasonal dinner block."""
        dinner_start, dinner_end = self.get_dinner_block(dt)
        return dinner_start <= dt.hour < dinner_end
    
    def generate_listening_days(self) -> List[datetime]:
        """Generate list of dates with listening activity."""
        days = []
        current = self.start_date
        
        while current <= self.end_date:
            is_weekend = current.weekday() >= 5
            prob = (self.config['listening_days']['weekend_probability'] if is_weekend
                   else self.config['listening_days']['weekday_probability'])
            
            if random.random() < prob:
                days.append(current)
            
            current += timedelta(days=1)
        
        print(f"Generated {len(days)} listening days")
        return days
    
    def parse_time(self, time_str: str) -> Tuple[int, int]:
        """Parse HH:MM to (hour, minute)."""
        h, m = time_str.split(':')
        return int(h), int(m)
    
    def create_session_time(self, date: datetime, session_config: Dict) -> Optional[datetime]:
        """Create a session start time within allowed window."""
        start_h, start_m = self.parse_time(session_config['start'])
        end_h, end_m = self.parse_time(session_config['end'])
        
        # Handle overnight sessions (e.g., 23:30-01:30)
        if end_h < start_h:
            end_h += 24
        
        # Random minute within window
        total_minutes = (end_h * 60 + end_m) - (start_h * 60 + start_m)
        if total_minutes <= 0:
            return None
        
        offset_minutes = random.randint(0, total_minutes - 30)  # leave 30min buffer
        
        session_time = date.replace(hour=start_h, minute=start_m, second=0, microsecond=0)
        session_time += timedelta(minutes=offset_minutes)
        
        # Adjust for overnight wrap
        if session_time.hour >= 24:
            session_time -= timedelta(hours=24)
            session_time += timedelta(days=1)
        
        return session_time
    
    def get_session_configs_for_day(self, date: datetime) -> List[Dict]:
        """Get applicable session configs for a date."""
        is_weekend = date.weekday() >= 5
        
        if is_weekend:
            sessions = self.config['weekend_sessions']
        else:
            sessions = self.config['weekday_sessions']
        
        # Filter by weight (probability)
        selected = []
        for name, cfg in sessions.items():
            if random.random() < cfg['weight']:
                selected.append(cfg)
        
        return selected
    
    def select_songs_for_session(self, available_songs: List[Dict], 
                                 session_type: str, previous_artist: Optional[str],
                                 current_date: datetime) -> List[Dict]:
        """Select songs for a session with realistic artist mixing."""
        # Filter songs by release date (create new list, don't modify available_songs)
        date_filtered_songs = [s for s in available_songs if self.can_play_on_date(s, current_date)]
        
        if not date_filtered_songs:
            return []
        
        is_weekend = 'weekend' in session_type
        
        if is_weekend:
            size_range = self.config['session_sizes']['weekend']
        elif 'morning' in session_type:
            size_range = self.config['session_sizes']['weekday_morning']
        elif 'afternoon' in session_type:
            size_range = self.config['session_sizes']['weekday_afternoon']
        elif 'evening' in session_type:
            size_range = self.config['session_sizes']['weekday_evening']
        else:
            size_range = self.config['session_sizes']['short']
        
        # Occasionally allow marathon sessions
        if random.random() < self.config['special_events']['marathon_session_probability']:
            size_range = (10, 20)
        
        # Occasionally short session
        if random.random() < 0.15:
            size_range = self.config['session_sizes']['short']
        
        session_size = random.randint(*size_range)
        session_size = min(session_size, len(date_filtered_songs))
        
        if session_size == 0:
            return []
        
        # Build session with artist mixing logic
        session_songs = []
        artist_prefs = self.config['artist_preferences']
        
        # Track recently played artists (last 5 songs)
        recent_artists = [previous_artist] if previous_artist else []
        
        for i in range(session_size):
            # Decide selection strategy
            same_artist = (len(session_songs) > 0 and 
                          random.random() < artist_prefs['same_artist_continuation'])
            
            discovery = random.random() < artist_prefs['discovery_mode']
            
            if same_artist and session_songs:
                # Continue with same artist
                target_artist = session_songs[-1]['artists']
                candidates = [s for s in date_filtered_songs if s['artists'] == target_artist]
            elif discovery:
                # Pick an artist not in recent history
                candidates = [s for s in date_filtered_songs 
                             if s['artists'] not in recent_artists[-5:]]
                if not candidates:
                    candidates = date_filtered_songs
            else:
                # Weighted random selection
                candidates = date_filtered_songs.copy()
                
                # Boost Taylor Swift
                taylor_songs = [s for s in candidates if 'taylor swift' in s['artists'].lower()]
                if taylor_songs:
                    boost_count = int(len(taylor_songs) * (artist_prefs['taylor_swift_boost'] - 1))
                    candidates.extend(taylor_songs * boost_count)
            
            if not candidates:
                break
            
            song = random.choice(candidates)
            session_songs.append(song)
            # Remove from BOTH lists
            available_songs.remove(song)
            date_filtered_songs.remove(song)
            
            # Update recent artists
            recent_artists.append(song['artists'])
            if len(recent_artists) > 10:
                recent_artists.pop(0)
        
        return session_songs
    
    def calculate_next_start_time(self, current_time: datetime, 
                                  song_duration_minutes: float) -> datetime:
        """Calculate next song start time with realistic gap."""
        # Song ends at
        end_time = current_time + timedelta(minutes=song_duration_minutes)
        
        # Minimum gap
        min_gap = self.config['song_gaps']['min']
        
        # Decide gap length
        if random.random() < self.config['song_gaps']['long_gap_probability']:
            gap = random.choice(self.config['song_gaps']['occasional_long'])
        else:
            gap = random.randint(min_gap, self.config['song_gaps']['typical_max'])
        
        next_start = end_time + timedelta(minutes=gap)
        return next_start
    
    def generate_sessions_for_day(self, date: datetime, available_songs: List[Dict],
                                  previous_artist: Optional[str]) -> List[Tuple[datetime, List[Dict]]]:
        """Generate listening sessions for a single day."""
        sessions = []
        session_configs = self.get_session_configs_for_day(date)
        
        if not session_configs:
            return sessions
        
        # Decide number of sessions
        min_sess, max_sess = self.config['listening_days']['sessions_per_day']
        num_sessions = random.randint(min_sess, min(max_sess, len(session_configs)))
        
        # Pick random session configs
        chosen_configs = random.sample(session_configs, min(num_sessions, len(session_configs)))
        
        # Sort by start time to avoid conflicts
        chosen_configs.sort(key=lambda c: self.parse_time(c['start']))
        
        for i, cfg in enumerate(chosen_configs):
            session_time = self.create_session_time(date, cfg)
            if not session_time or not available_songs:
                continue
            
            # Determine session type
            is_weekend = date.weekday() >= 5
            session_type = 'weekend' if is_weekend else 'weekday'
            
            # Select songs
            session_songs = self.select_songs_for_session(
                available_songs, session_type, previous_artist, date
            )
            
            if session_songs:
                sessions.append((session_time, session_songs))
                previous_artist = session_songs[-1]['artists']
        
        return sessions
    
    def assign_exact_times(self) -> None:
        """Main logic: assign realistic dates and times to all songs."""
        # Separate instant-listen songs from regular pool
        instant_listen_songs = []
        regular_songs = []
        
        for song in self.songs:
            if self.should_prioritize_for_instant_listen(song):
                instant_listen_songs.append(song)
            else:
                regular_songs.append(song)
        
        print(f"Instant listen songs: {len(instant_listen_songs)}")
        print(f"Regular songs: {len(regular_songs)}")
        
        # Shuffle regular songs to randomize album/storage order
        songs_pool = regular_songs.copy()
        random.shuffle(songs_pool)
        
        listening_days = self.generate_listening_days()
        random.shuffle(listening_days)
        
        assigned = []
        previous_artist = None
        
        # First, assign instant-listen songs right after their release
        if instant_listen_songs:
            print(f"Processing {len(instant_listen_songs)} instant-listen songs...")
            instant_cfg = self.config['instant_listening']
            
            # Group by release date
            songs_by_release = defaultdict(list)
            for song in instant_listen_songs:
                release_date = self.get_song_release_date(song)
                if release_date:
                    # Normalize to date only for grouping
                    release_day = release_date.date()
                    songs_by_release[release_day].append((song, release_date))
            
            # Assign each release group
            for release_day, songs_with_time in sorted(songs_by_release.items()):
                # Pick how many songs to listen on release day
                num_songs = random.randint(*instant_cfg['first_listen_songs'])
                num_songs = min(num_songs, len(songs_with_time))
                
                # Select random songs from this release
                selected = random.sample(songs_with_time, num_songs)
                
                for song, release_datetime in selected:
                    # Calculate listen time: release + 1-3 hours
                    hours_after = random.randint(*instant_cfg['hours_after_release'])
                    minutes_after = random.randint(0, 59)
                    
                    listen_time = release_datetime + timedelta(hours=hours_after, minutes=minutes_after)
                    
                    # Create record
                    record = song.copy()
                    record.pop('exactTimePlayed', None)
                    record['lastPlayed'] = int(listen_time.timestamp() * 1000)
                    record['plays'] = self.randomize_play_count(song)
                    
                    assigned.append(record)
                    
                    # Remove from instant pool so it goes to regular pool for later plays
                    instant_listen_songs.remove(song)
            
            # Add remaining instant songs to regular pool for normal distribution
            songs_pool.extend(instant_listen_songs)
            random.shuffle(songs_pool)
            
            print(f"Assigned {len(assigned)} instant-listen records")
        
        for day in listening_days:
            if not songs_pool:
                break
            
            sessions = self.generate_sessions_for_day(day, songs_pool, previous_artist)
            
            for session_start, session_songs in sessions:
                current_time = session_start
                
                for song in session_songs:
                    # Adjust time if in dinner block (shift forward)
                    if self.is_blocked_time(current_time):
                        if random.random() > self.config['special_events']['post_dinner_probability']:
                            # Skip dinner time, resume after
                            dinner_start, dinner_end = self.get_dinner_block(current_time)
                            current_time = current_time.replace(hour=dinner_end, minute=0)
                    
                    duration = self.estimate_duration(song)
                    
                    # Create record
                    record = song.copy()
                    record.pop('exactTimePlayed', None)
                    record['lastPlayed'] = int(current_time.timestamp() * 1000)
                    record['plays'] = self.randomize_play_count(song)
                    
                    assigned.append(record)
                    
                    # Calculate next start time
                    current_time = self.calculate_next_start_time(current_time, duration)
                    previous_artist = song['artists']
        
        # Handle any remaining songs (distribute to random times)
        if songs_pool:
            print(f"Note: {len(songs_pool)} songs remain. Distributing across existing days...")
            
            # Create additional mini-sessions for remaining songs
            remaining_days = listening_days.copy()
            random.shuffle(remaining_days)
            
            songs_per_day = max(1, len(songs_pool) // len(remaining_days))
            
            for i, song in enumerate(songs_pool):
                day_idx = i // max(1, songs_per_day)
                if day_idx >= len(remaining_days):
                    day_idx = random.randint(0, len(remaining_days) - 1)
                
                random_day = remaining_days[day_idx]
                
                # Pick a random time slot
                is_weekend = random_day.weekday() >= 5
                if is_weekend:
                    random_hour = random.randint(10, 22)
                else:
                    # Weekday hours
                    slot = random.choice([
                        random.randint(10, 13),
                        random.randint(15, 18),
                        random.randint(20, 22)
                    ])
                    random_hour = slot
                
                random_min = random.randint(0, 59)
                random_time = random_day.replace(hour=random_hour, minute=random_min, 
                                               second=random.randint(0, 59))
                
                record = song.copy()
                record.pop('exactTimePlayed', None)
                record['lastPlayed'] = int(random_time.timestamp() * 1000)
                record['plays'] = self.randomize_play_count(song)
                assigned.append(record)
        
        # Sort chronologically
        assigned.sort(key=lambda r: r['lastPlayed'])
        
        self.output_records = assigned
        print(f"Assigned times to {len(assigned)} songs")
    
    def validate(self) -> bool:
        """Validate generated history."""
        print("\nValidating...")
        
        if len(self.output_records) != len(self.songs):
            print(f"ERROR: Record count mismatch. Expected {len(self.songs)}, got {len(self.output_records)}")
            return False
        
        # Check all have required fields
        for i, record in enumerate(self.output_records):
            if 'lastPlayed' not in record:
                print(f"ERROR: Record {i} missing lastPlayed")
                return False
            if 'exactTimePlayed' in record:
                print(f"ERROR: Record {i} still has exactTimePlayed")
                return False
        
        # Check chronological order
        for i in range(len(self.output_records) - 1):
            if self.output_records[i]['lastPlayed'] > self.output_records[i + 1]['lastPlayed']:
                print(f"ERROR: Records not chronological at index {i}")
                return False
        
        # Check gaps (sample)
        cfg = self.config['validation']
        overlap_count = 0
        
        for i in range(min(100, len(self.output_records) - 1)):
            curr_ms = self.output_records[i]['lastPlayed']
            next_ms = self.output_records[i + 1]['lastPlayed']
            
            gap_minutes = (next_ms - curr_ms) / 1000 / 60
            
            if gap_minutes < cfg['min_gap_minutes']:
                overlap_count += 1
        
        if overlap_count > 0:
            print(f"Warning: {overlap_count} gaps < {cfg['min_gap_minutes']} min in sample")
        
        # Check date range
        first_date = datetime.fromtimestamp(self.output_records[0]['lastPlayed'] / 1000)
        last_date = datetime.fromtimestamp(self.output_records[-1]['lastPlayed'] / 1000)
        
        print(f"Date range: {first_date.date()} to {last_date.date()}")
        print(f"Total songs: {len(self.output_records)}")
        
        # Artist distribution
        artists = Counter(r.get('artists', 'Unknown') for r in self.output_records)
        print(f"Top 5 artists: {artists.most_common(5)}")
        
        print("Validation passed!")
        return True
    
    def save(self, output_path: str) -> None:
        """Save updated listening history."""
        path = Path(output_path)
        
        # Backup original
        if path.exists():
            backup_path = Path(str(path) + self.config['backup_suffix'])
            shutil.copy2(path, backup_path)
            print(f"Backup saved: {backup_path}")
        
        # Convert to dict keyed by trackId
        entries = {}
        for r in self.output_records:
            entry = {k: v for k, v in r.items() if k != 'exactTimePlayed'}
            entries[entry['trackId']] = entry
        
        output = {
            'version': 1,
            'entries': entries
        }
        
        with open(path, 'w', encoding='utf-8') as f:
            json.dump(output, f, indent=2, ensure_ascii=False)
        
        print(f"Saved: {path}")
    
    def run(self, input_file: str, output_file: Optional[str] = None) -> None:
        """Main execution flow."""
        print("=" * 60)
        print("Listening History Generator")
        print("=" * 60)
        
        output_file = output_file or input_file
        
        self.load_data(input_file)
        self.parse_dates()
        self.assign_exact_times()
        
        if not self.validate():
            print("Validation failed. Not saving.")
            return
        
        self.save(output_file)
        
        print("\nDone!")
        print("=" * 60)


# ============================================================================
# Entry Point
# ============================================================================

def main():
    generator = ListeningHistoryGenerator(CONFIG)
    
    # Resolve input path relative to script location
    script_dir = Path(__file__).parent
    input_path = (script_dir / CONFIG['input_file']).resolve()
    
    generator.run(str(input_path))


if __name__ == '__main__':
    main()
