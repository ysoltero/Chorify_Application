const chai = require('chai');
const chaiHttp = require('chai-http');
const app = require('../app');
const db = require('../ProjectSourceCode/src/db');
const { expect } = chai;

chai.use(chaiHttp);

describe('API Integration Tests: /pet', () => {
  const username = 'pet_test_user';
  const password = 'Password123!';
  let agent;

  before(async () => {
    await db.none(
      'DELETE FROM users WHERE username = $1',
      [username]
    );

    agent = chai.request.agent(app);

    const registration = await agent
      .post('/register')
      .send({username, password});

    expect(registration).to.have.status(200);

    const login = await agent
      .post('/login')
      .send({username, password});

    expect(login).to.have.status(200);
  });

  after(async () => {
    if (agent) agent.close();

    await db.none(
      'DELETE FROM users WHERE username = $1',
      [username]
    );
  });

  it('should reject requests without a session', async () => {
    const res = await chai.request(app).get('/pet');

    expect(res).to.have.status(401);
  });

  it('should return the accessory catalog and user inventory', async () => {
    const res = await agent.get('/pet');

    expect(res).to.have.status(200);
    expect(res.body.balance).to.equal(0);
    expect(res.body.items).to.be.an('array');
    expect(res.body.items).to.have.lengthOf(29);
    expect(res.body.inventory).to.be.an('array').that.is.empty;

    const cap = res.body.items.find(
      item => item.name === 'Baseball Cap'
    );

    expect(cap).to.exist;
    expect(cap.price).to.equal(10);
    expect(cap.image_path).to.equal(
      '/images/accessories/baseball-cap.png'
    );
  });

  it('should reject purchases without enough points', async () => {
    const catalog = await agent.get('/pet');

    const item = catalog.body.items.find(
      item => item.name === 'Royal Crown'
    );

    expect(item).to.exist;

    const res = await agent
      .post('/pet/buy')
      .send({item_id: item.item_id});

    expect(res).to.have.status(400);
  });

  it('should purchase, equip, and unequip an accessory', async () => {
    await db.none(
      `INSERT INTO pet_wallets (username, balance)
       VALUES ($1, 20)
       ON CONFLICT (username)
       DO UPDATE SET balance = 20`,
      [username]
    );

    const catalog = await agent.get('/pet');

    const item = catalog.body.items.find(
      item => item.name === 'Baseball Cap'
    );

    expect(item).to.exist;

    const purchase = await agent
      .post('/pet/buy')
      .send({item_id: item.item_id});

    expect(purchase).to.have.status(200);
    expect(purchase.body.balance).to.equal(10);

    const equip = await agent
      .patch('/pet/equip')
      .send({item_id: item.item_id});

    expect(equip).to.have.status(200);

    const equipped = await agent.get('/pet');

    expect(equipped.body.inventory).to.have.lengthOf(1);
    expect(equipped.body.inventory[0].equipped).to.be.true;
    expect(equipped.body.balance).to.equal(10);

    const duplicate = await agent
      .post('/pet/buy')
      .send({item_id: item.item_id});

    expect(duplicate).to.have.status(409);

    const unequip = await agent
      .patch('/pet/unequip')
      .send({item_id: item.item_id});

    expect(unequip).to.have.status(200);

    const updated = await agent.get('/pet');

    expect(updated.body.inventory[0].equipped).to.be.false;
    expect(updated.body.balance).to.equal(10);
  });
});

after(async () => {
  await db.$pool.end();
});
