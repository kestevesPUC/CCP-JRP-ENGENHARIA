'use strict';
const CrudRepository = require('./CrudRepository');
const { CLIENTE_FIELDS } = require('../../domain/cadastros');

class ClienteRepository extends CrudRepository {
  constructor(db) {
    super(db, 'clientes', Object.keys(CLIENTE_FIELDS));
  }
}

module.exports = ClienteRepository;
