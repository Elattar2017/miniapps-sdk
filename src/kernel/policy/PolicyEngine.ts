/**
 * Policy Engine - RBAC/ABAC policy evaluation
 * @module kernel/policy/PolicyEngine
 *
 * Implements deny-first policy evaluation:
 * 1. Deny rules are evaluated first (sorted by priority, highest first)
 * 2. If any deny rule matches, access is denied
 * 3. Allow rules are evaluated next (sorted by priority, highest first)
 * 4. If any allow rule matches, access is granted
 * 5. Default: deny (if no rule matches)
 */

import { logger } from '../../utils/logger';
import { matchesRule } from './matchesRule';
import { PolicyCache } from './PolicyCache';
import type {
  IPolicyEngine,
  PolicyRule,
  PolicyContext,
  PolicyDecision,
} from '../../types';

export class PolicyEngine implements IPolicyEngine {
  private readonly log = logger.child({ component: 'PolicyEngine' });
  private policies: PolicyRule[] = [];
  private readonly cache: PolicyCache;

  constructor() {
    this.cache = new PolicyCache();
  }

  /**
   * Load policy rules into the engine.
   * Policies are sorted by priority (highest first) for deterministic evaluation.
   * Replaces any existing policies.
   */
  loadPolicies(policies: PolicyRule[]): void {
    this.policies = [...policies].sort(
      (a, b) => (b.priority ?? 0) - (a.priority ?? 0),
    );
    this.cache.clear();
    this.log.info('Policies loaded', { count: this.policies.length });
  }

  /**
   * Evaluate a policy context against all loaded rules.
   *
   * Evaluation order:
   * 1. Check cache for a previous decision
   * 2. Evaluate deny rules first (any match => denied)
   * 3. Evaluate allow rules (any match => allowed)
   * 4. Default deny if no rule matches
   */
  async evaluate(context: PolicyContext): Promise<PolicyDecision> {
    const cacheKey = JSON.stringify([context.resource, context.action, context.userId, context.tenantId,
      context.moduleId, context.roles?.slice().sort(), context.attributes]);

    // Check cache
    const cached = this.cache.get(cacheKey);
    if (cached) {
      this.log.debug('Policy decision from cache', { allowed: cached.allowed });
      return cached;
    }

    // Separate deny and allow rules (already sorted by priority)
    const denyRules = this.policies.filter((r) => r.effect === 'deny');
    const allowRules = this.policies.filter((r) => r.effect === 'allow');

    // Evaluate deny rules first
    for (const rule of denyRules) {
      if (matchesRule(rule, context)) {
        const decision: PolicyDecision = {
          allowed: false,
          rule,
          reason: `Denied by rule: ${rule.id}`,
        };
        this.cache.set(cacheKey, decision);
        this.log.info('Access denied by policy', {
          ruleId: rule.id,
          resource: context.resource,
          action: context.action,
          userId: context.userId,
        });
        return decision;
      }
    }

    // Evaluate allow rules
    for (const rule of allowRules) {
      if (matchesRule(rule, context)) {
        const decision: PolicyDecision = {
          allowed: true,
          rule,
          reason: `Allowed by rule: ${rule.id}`,
        };
        this.cache.set(cacheKey, decision);
        this.log.debug('Access allowed by policy', {
          ruleId: rule.id,
          resource: context.resource,
          action: context.action,
        });
        return decision;
      }
    }

    // Default deny
    const decision: PolicyDecision = {
      allowed: false,
      reason: 'No matching policy rule found - default deny',
    };
    this.cache.set(cacheKey, decision);
    this.log.info('Access denied by default (no matching rule)', {
      resource: context.resource,
      action: context.action,
      userId: context.userId,
    });
    return decision;
  }

  /**
   * Clear all loaded policies and the decision cache.
   */
  clearPolicies(): void {
    this.policies = [];
    this.cache.clear();
    this.log.info('All policies cleared');
  }

  /**
   * Get a copy of the currently loaded policies.
   */
  getPolicies(): PolicyRule[] {
    return [...this.policies];
  }
}
