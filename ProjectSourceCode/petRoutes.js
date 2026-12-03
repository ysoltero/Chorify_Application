const express = require('express');
const db = require('./src/db');
const router = express.Router();

router.get('/pet', async (req, res) => {
    const username = req.authUser;

    if (!username) {
        return res.status(401).json({message: 'Please log in'});
    }

    try {
        const wallet = await db.oneOrNone(
            'SELECT balance FROM pet_wallets WHERE username = $1',
            [username]
        );

        const items = await db.any(
            `SELECT * FROM pet_shop_items
             WHERE image_path IS NOT NULL
             ORDER BY price, name`
        );

        const inventory = await db.any(
            `SELECT s.*, i.quantity, i.equipped
             FROM pet_inventory i
             JOIN pet_shop_items s ON i.item_id = s.item_id
             WHERE i.username = $1 AND i.quantity > 0
             AND s.image_path IS NOT NULL`,
            [username]
        );

        return res.json({
            balance: wallet ? wallet.balance : 0,
            items,
            inventory
        });
    } catch (err) {
        console.error(err);
        return res.status(500).json({message: 'Failed to load pet'});
    }
});


router.post('/pet/buy', async (req, res) => {
    const username = req.authUser;
    const itemId = Number(req.body.item_id);

    if (!username) {
        return res.status(401).json({message: 'Please log in'});
    }

    if (!Number.isInteger(itemId) || itemId <= 0) {
        return res.status(400).json({message: 'Invalid item'});
    }

    try {
        const result = await db.tx(async t => {
            const item = await t.oneOrNone(
                `SELECT * FROM pet_shop_items
                 WHERE item_id = $1 AND image_path IS NOT NULL`,
                [itemId]
            );

            if (!item) {
                return {status: 404, message: 'Item not found'};
            }

            await t.none(
                `INSERT INTO pet_wallets (username, balance)
                 VALUES ($1, 0) ON CONFLICT DO NOTHING`,
                [username]
            );

            const wallet = await t.one(
                `SELECT balance FROM pet_wallets
                 WHERE username = $1 FOR UPDATE`,
                [username]
            );

            const owned = await t.oneOrNone(
                `SELECT quantity FROM pet_inventory
                 WHERE username = $1 AND item_id = $2`,
                [username, itemId]
            );

            if (owned && owned.quantity > 0) {
                return {status: 409, message: 'You already own this item'};
            }

            if (wallet.balance < item.price) {
                return {status: 400, message: 'Not enough points'};
            }

            const updated = await t.one(
                `UPDATE pet_wallets SET balance = balance - $1
                 WHERE username = $2 RETURNING balance`,
                [item.price, username]
            );

            await t.none(
                `INSERT INTO pet_inventory
                 (username, item_id, quantity, equipped)
                 VALUES ($1, $2, 1, FALSE)
                 ON CONFLICT (username, item_id)
                 DO UPDATE SET quantity = 1, equipped = FALSE`,
                [username, itemId]
            );

            return {
                status: 200,
                message: 'Item purchased!',
                balance: updated.balance
            };
        });

        return res.status(result.status).json(result);
    } catch (err) {
        console.error(err);
        return res.status(500).json({message: 'Purchase failed'});
    }
});

router.patch('/pet/equip', async (req, res) => {
    const username = req.authUser;
    const itemId = Number(req.body.item_id);

    if (!username) {
        return res.status(401).json({message: 'Please log in'});
    }

    if (!Number.isInteger(itemId) || itemId <= 0) {
        return res.status(400).json({message: 'Invalid item'});
    }

    try {
        const result = await db.tx(async t => {
            await t.none(
                `INSERT INTO pet_wallets (username, balance)
                 VALUES ($1, 0) ON CONFLICT DO NOTHING`,
                [username]
            );

            await t.one(
                `SELECT balance FROM pet_wallets
                 WHERE username = $1 FOR UPDATE`,
                [username]
            );

            const item = await t.oneOrNone(
                `SELECT s.category FROM pet_inventory i
                 JOIN pet_shop_items s ON i.item_id = s.item_id
                 WHERE i.username = $1 AND i.item_id = $2
                 AND i.quantity > 0 AND s.image_path IS NOT NULL`,
                [username, itemId]
            );

            if (!item) return false;

            await t.none(
                `UPDATE pet_inventory SET equipped = FALSE
                 WHERE username = $1 AND item_id IN (
                     SELECT item_id FROM pet_shop_items
                     WHERE category = $2
                 )`,
                [username, item.category]
            );

            await t.none(
                `UPDATE pet_inventory SET equipped = TRUE
                 WHERE username = $1 AND item_id = $2`,
                [username, itemId]
            );

            return true;
        });

        if (!result) {
            return res.status(403).json({message: 'You do not own this item'});
        }

        return res.json({message: 'Item equipped!'});
    } catch (err) {
        console.error(err);
        return res.status(500).json({message: 'Failed to equip item'});
    }
});

router.patch('/pet/unequip', async (req, res) => {
    const username = req.authUser;
    const itemId = Number(req.body.item_id);

    if (!username) {
        return res.status(401).json({message: 'Please log in'});
    }

    if (!Number.isInteger(itemId) || itemId <= 0) {
        return res.status(400).json({message: 'Invalid item'});
    }

    try {
        const item = await db.oneOrNone(
            `UPDATE pet_inventory SET equipped = FALSE
             WHERE username = $1 AND item_id = $2
             AND quantity > 0 RETURNING item_id`,
            [username, itemId]
        );

        if (!item) {
            return res.status(403).json({message: 'You do not own this item'});
        }

        return res.json({message: 'Item unequipped!'});
    } catch (err) {
        console.error(err);
        return res.status(500).json({message: 'Failed to unequip item'});
    }
});

module.exports = router;
