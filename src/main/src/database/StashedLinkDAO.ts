import type {Knex} from 'knex'
import {MAX_STASHED_LINKS} from '../constants/dashPayEnhancements'
import {
  StashedLink,
  StashedLinkRow,
  stashedLinkFromRow,
} from '../types/DashPayEnhancements'
import type {Network} from '../types/Network'

export class StashedLinkDAO {
  private readonly knex: Knex

  constructor(knex: Knex) {
    this.knex = knex
  }

  async listByNetwork(network: Network, nowSecs: number): Promise<StashedLink[]> {
    await this.pruneExpired(network, nowSecs)
    const rows = await this.knex<StashedLinkRow>('stashed_links')
      .where('network', network)
      .orderBy('stashed_at', 'desc')
      .limit(MAX_STASHED_LINKS)
    return rows.map(stashedLinkFromRow)
  }

  async getRowById(network: Network, id: string): Promise<StashedLinkRow | null> {
    const row = await this.knex<StashedLinkRow>('stashed_links')
      .where({network, id})
      .first()
    return row ?? null
  }

  async upsert(row: StashedLinkRow): Promise<void> {
    await this.knex('stashed_links')
      .insert(row)
      .onConflict(['network', 'id'])
      .merge(['encrypted_uri', 'expires_at'])
  }

  async deleteById(network: Network, id: string): Promise<void> {
    await this.knex('stashed_links').where({network, id}).delete()
  }

  async pruneExpired(network: Network, nowSecs: number): Promise<void> {
    await this.knex('stashed_links')
      .where('network', network)
      .where('expires_at', '<=', nowSecs)
      .delete()
  }
}
