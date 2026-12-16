const express = require('express');
const router = express.Router();
const db = require('../db');
const jwt = require('jsonwebtoken');
const verifyToken = require('../middleware/verifyToken');

// Public search stays available when a visitor's sign-in cookie has expired.
function viewerId(req) {
    try {
        return jwt.verify(req.cookies?.token, process.env.JWT_SECRET).user_id;
    } catch {
        return null;
    }
}

function pageOffset(req, res) {
    const value = req.query.offset ?? '0';
    if (typeof value !== 'string' || !/^\d{1,5}$/.test(value) || Number(value) > 10000) {
        res.status(400).json({ error: 'Invalid page offset' });
        return null;
    }
    return Number(value);
}

const playerFields = `u.username, p.element, p.bio,
    EXISTS (SELECT 1 FROM user_follows f WHERE f.follower_id = $1 AND f.followed_id = u.user_id) AS following`;

router.get('/', async (req, res) => {
    const search = req.query.search;
    if (typeof search !== 'string' || search.trim().length < 2 || search.trim().length > 64) {
        return res.status(400).json({ error: 'Enter between 2 and 64 characters' });
    }
    const offset = pageOffset(req, res);
    if (offset === null) return;
    // Treat SQL pattern characters as literal parts of a username.
    const prefix = search.trim().toLowerCase().replace(/[\\%_]/g, '\\$&') + '%';
    try {
        const result = await db.query({
            text: `SELECT ${playerFields} FROM users u JOIN user_profiles p ON p.user_id = u.user_id
                WHERE (LOWER(u.username) COLLATE "C") LIKE $2
                ORDER BY LOWER(u.username) COLLATE "C", u.username LIMIT 31 OFFSET $3`,
            values: [viewerId(req), prefix, offset]
        });
        return res.json({ players: result.rows.slice(0, 30), hasMore: result.rows.length > 30 });
    } catch {
        return res.status(500).json({ error: 'Failed to search players' });
    }
});

router.get('/me/following/count', verifyToken, async (req, res) => {
    try {
        const result = await db.query({
            text: 'SELECT COUNT(*)::int AS count FROM user_follows WHERE follower_id = $1',
            values: [req.user.user_id]
        });
        return res.json(result.rows[0]);
    } catch {
        return res.status(500).json({ error: 'Failed to count followed players' });
    }
});

router.get('/me/following', verifyToken, async (req, res) => {
    const offset = pageOffset(req, res);
    if (offset === null) return;
    try {
        const result = await db.query({
            text: `SELECT ${playerFields} FROM user_follows follows
                JOIN users u ON u.user_id = follows.followed_id
                JOIN user_profiles p ON p.user_id = u.user_id
                WHERE follows.follower_id = $1
                ORDER BY LOWER(u.username) COLLATE "C", u.username LIMIT 31 OFFSET $2`,
            values: [req.user.user_id, offset]
        });
        return res.json({ players: result.rows.slice(0, 30), hasMore: result.rows.length > 30 });
    } catch {
        return res.status(500).json({ error: 'Failed to retrieve followed players' });
    }
});

router.get('/:username/follow', verifyToken, async (req, res) => {
    try {
        const result = await db.query({
            text: `SELECT EXISTS (SELECT 1 FROM user_follows f
                WHERE f.follower_id = $1 AND f.followed_id = u.user_id) AS following
                FROM users u JOIN user_profiles p ON p.user_id = u.user_id WHERE u.username = $2`,
            values: [req.user.user_id, req.params.username]
        });
        if (!result.rows.length) return res.status(404).json({ error: 'User not found' });
        return res.json(result.rows[0]);
    } catch {
        return res.status(500).json({ error: 'Failed to retrieve follow status' });
    }
});

router.put('/:username/follow', verifyToken, async (req, res) => {
    try {
        const result = await db.query({
            text: `INSERT INTO user_follows (follower_id, followed_id)
                SELECT $1::bigint, u.user_id FROM users u JOIN user_profiles p ON p.user_id = u.user_id
                WHERE u.username = $2 AND u.user_id <> $1::bigint
                ON CONFLICT DO NOTHING RETURNING followed_id`,
            values: [req.user.user_id, req.params.username]
        });
        // Distinguish an idempotent follow from a missing target or self-follow.
        if (!result.rows.length) {
            const target = await db.query({
                text: 'SELECT u.user_id FROM users u JOIN user_profiles p ON p.user_id = u.user_id WHERE u.username = $1',
                values: [req.params.username]
            });
            if (!target.rows.length) return res.status(404).json({ error: 'User not found' });
            if (String(target.rows[0].user_id) === String(req.user.user_id)) {
                return res.status(400).json({ error: 'You cannot follow yourself' });
            }
        }
        return res.json({ following: true });
    } catch {
        return res.status(500).json({ error: 'Failed to follow player' });
    }
});

router.delete('/:username/follow', verifyToken, async (req, res) => {
    try {
        await db.query({
            text: `DELETE FROM user_follows WHERE follower_id = $1
                AND followed_id = (SELECT user_id FROM users WHERE username = $2)`,
            values: [req.user.user_id, req.params.username]
        });
        return res.json({ following: false });
    } catch {
        return res.status(500).json({ error: 'Failed to unfollow player' });
    }
});

router.get("/:username", (req, res) => {
    const query = {
        text: `SELECT p.* FROM user_profiles p JOIN users u ON p.user_id = u.user_id WHERE u.username = $1`,
        values: [req.params.username]
    }
    db.query(query, (err, queryRes) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        else if (queryRes.rows.length === 0) {
            return res.status(404).json({ error: 'User not found' });
        }
        return res.json(queryRes.rows[0]);
    });
});

router.get('/:username/discovered-characters', (req, res) => {

    const query = {
        text: `SELECT COUNT(*) FROM discovered_characters WHERE user_id = (SELECT user_id FROM users WHERE username = $1)`,
        values: [req.params.username]
    }
    db.query(query, (err, queryRes) => {
        if (err) {
            return res.status(500).json({ error: 'Failed to retrieve data' });
        }
        return res.json(queryRes.rows[0]);
    });
});

module.exports = router;
