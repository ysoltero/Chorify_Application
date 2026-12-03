function renderAccessories(container, inventory) {
    container.replaceChildren();

    inventory.filter(item => item.equipped).forEach(item => {
        const image = document.createElement('img');

        image.src = item.image_path;
        image.alt = item.name;
        image.className = 'pet-accessory';

        image.style.left = item.position_x + '%';
        image.style.top = item.position_y + '%';
        image.style.width = item.display_width + '%';

        container.appendChild(image);
    });
}

async function loadDashboardPet() {
    const container = document.getElementById('dashboardAccessories');

    if (!container) return;

    try {
        const response = await fetch('/pet');

        if (!response.ok) return;

        const data = await response.json();
        renderAccessories(container, data.inventory);
    } catch (error) {
        console.error('Unable to load pet:', error);
    }
}

document.addEventListener('DOMContentLoaded', loadDashboardPet);

async function loadProfilePet() {
    const shop = document.getElementById('petShop');

    if (!shop) return;

    try {
        const response = await fetch('/pet');

        if (!response.ok) {
            throw new Error('Unable to load point shop');
        }

        const data = await response.json();

        document.getElementById('petBalance').textContent = data.balance;

        renderAccessories(
            document.getElementById('profileAccessories'),
            data.inventory
        );

        renderShop(data);
        renderInventory(data);
    } catch (error) {
        document.getElementById('petMessage').textContent = error.message;
    }
}

document.addEventListener('DOMContentLoaded', loadProfilePet);

function createPetCard(item, label, disabled, action) {
    const card = document.createElement('div');
    card.className = 'pet-item';

    const image = document.createElement('img');
    image.src = item.image_path;
    image.alt = item.name;

    const name = document.createElement('h6');
    name.textContent = item.name;

    const price = document.createElement('p');
    price.className = 'text-muted';
    price.textContent = item.price + ' points';

    const button = document.createElement('button');
    button.className = 'btn btn-dark btn-sm';
    button.type = 'button';
    button.textContent = label;
    button.disabled = disabled;

    button.addEventListener('click', () => {
        petAction(action, item.item_id);
    });

    card.append(image, name, price, button);

    return card;
}

function renderShop(data) {
    const shop = document.getElementById('petShop');
    shop.replaceChildren();

    data.items.forEach(item => {
        const owned = data.inventory.some(
            ownedItem => ownedItem.item_id === item.item_id
        );

        const affordable = data.balance >= item.price;

        let label = 'Buy';

        if (owned) {
            label = 'Owned';
        } else if (!affordable) {
            label = 'Not enough points';
        }

        const card = createPetCard(
            item,
            label,
            owned || !affordable,
            'buy'
        );

        shop.appendChild(card);
    });
}

function renderInventory(data) {
    const inventory = document.getElementById('petInventory');
    inventory.replaceChildren();

    if (data.inventory.length === 0) {
        inventory.textContent = 'No accessories purchased yet.';
        return;
    }

    data.inventory.forEach(item => {
        const card = createPetCard(
            item,
            item.equipped ? 'Unequip' : 'Equip',
            false,
            item.equipped ? 'unequip' : 'equip'
        );

        if (item.equipped) {
            card.classList.add('pet-item-equipped');
        }

        inventory.appendChild(card);
    });
}

let petActionPending = false;

async function petAction(action, itemId) {
    if (petActionPending) return;

    petActionPending = true;

    const message = document.getElementById('petMessage');

    try {
        const response = await fetch('/pet/' + action, {
            method: action === 'buy' ? 'POST' : 'PATCH',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({item_id: itemId})
        });

        const data = await response.json();

        message.textContent = data.message;
        message.className = response.ok
            ? 'alert alert-success mt-3'
            : 'alert alert-danger mt-3';

        if (response.ok) {
            await loadProfilePet();
        }
    } catch (error) {
        message.textContent = 'Unable to complete action.';
        message.className = 'alert alert-danger mt-3';
    } finally {
        petActionPending = false;
    }
}
