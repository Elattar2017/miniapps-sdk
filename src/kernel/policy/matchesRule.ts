// The SDK and API build independently. docs/check-contracts.cjs checks both copies.
type PolicyCondition = { field: string; operator: string; value: unknown };
type PolicyRule = { resource: string; action: string; conditions?: PolicyCondition[] };
type PolicyContext = {
  resource: string;
  action: string;
  userId: string;
  moduleId?: string;
  roles?: string[];
  tenantId?: string;
  attributes?: Record<string, unknown>;
};

/**
 * Check if a rule matches the given context.
 * A rule matches if:
 * 1. The resource matches (exact or wildcard '*')
 * 2. The action matches (exact or wildcard '*')
 * 3. All conditions (if any) are satisfied
 */
export function matchesRule(rule: PolicyRule, context: PolicyContext): boolean {
  const moduleResource = context.resource.startsWith('module:');
  if (
    rule.resource !== '*' &&
    rule.resource !== context.resource &&
    !(moduleResource && rule.resource === 'module:*')
  ) {
    return false;
  }

  // The operator portal's module load action covers tile visibility and opening.
  const load = moduleResource && rule.action === 'load' && ['view', 'open'].includes(context.action);
  if (rule.action !== '*' && rule.action !== context.action && !load) {
    return false;
  }

  // Check all conditions
  if (rule.conditions && rule.conditions.length > 0) {
    return matchesConditions(rule.conditions, context);
  }

  return true;
}

/**
 * Evaluate all conditions against the policy context.
 * All conditions must be satisfied (AND logic).
 *
 * Condition fields can reference:
 * - 'user.roles' => context.roles
 * - 'user.id' => context.userId
 * - 'tenant.id' => context.tenantId
 * - 'module.id' => context.moduleId
 * - Any key in context.attributes
 */
function matchesConditions(conditions: PolicyCondition[], context: PolicyContext): boolean {
  return conditions.every((condition) => evaluateCondition(condition, context));
}

/**
 * Evaluate a single condition against the context.
 */
function evaluateCondition(condition: PolicyCondition, context: PolicyContext): boolean {
  const fieldValue = resolveField(condition.field, context);
  const { operator, value: conditionValue } = condition;

  switch (operator) {
    case 'eq':
      return fieldValue === conditionValue;

    case 'neq':
      return fieldValue !== conditionValue;

    case 'in': {
      if (!Array.isArray(conditionValue)) return false;
      if (Array.isArray(fieldValue)) {
        // Check if any item in fieldValue is in conditionValue
        return fieldValue.some((item) => (conditionValue as unknown[]).includes(item));
      }
      return (conditionValue as unknown[]).includes(fieldValue);
    }

    case 'not_in': {
      if (!Array.isArray(conditionValue)) return true;
      if (Array.isArray(fieldValue)) {
        return !fieldValue.some((item) => (conditionValue as unknown[]).includes(item));
      }
      return !(conditionValue as unknown[]).includes(fieldValue);
    }

    case 'gt': {
      if (typeof fieldValue !== 'number' || typeof conditionValue !== 'number') return false;
      return fieldValue > conditionValue;
    }

    case 'lt': {
      if (typeof fieldValue !== 'number' || typeof conditionValue !== 'number') return false;
      return fieldValue < conditionValue;
    }

    case 'contains': {
      if (typeof fieldValue === 'string' && typeof conditionValue === 'string') {
        return fieldValue.includes(conditionValue);
      }
      if (Array.isArray(fieldValue)) {
        return fieldValue.includes(conditionValue);
      }
      return false;
    }

    case 'gte': {
      if (typeof fieldValue !== 'number' || typeof conditionValue !== 'number') return false;
      return fieldValue >= conditionValue;
    }

    case 'lte': {
      if (typeof fieldValue !== 'number' || typeof conditionValue !== 'number') return false;
      return fieldValue <= conditionValue;
    }

    case 'startsWith': {
      if (typeof fieldValue !== 'string' || typeof conditionValue !== 'string') return false;
      return fieldValue.startsWith(conditionValue);
    }

    case 'endsWith': {
      if (typeof fieldValue !== 'string' || typeof conditionValue !== 'string') return false;
      return fieldValue.endsWith(conditionValue);
    }

    case 'regex': {
      if (typeof fieldValue !== 'string' || typeof conditionValue !== 'string') return false;
      if (conditionValue.length > 200) {
        return false;
      }
      try {
        const regex = new RegExp(conditionValue);
        return regex.test(fieldValue);
      } catch {
        return false;
      }
    }

    case 'exists': {
      return fieldValue !== undefined && fieldValue !== null;
    }

    case 'not_exists': {
      return fieldValue === undefined || fieldValue === null;
    }

    default:
      return false;
  }
}

/**
 * Resolve a dotted field path to a value from the policy context.
 *
 * Supported field paths:
 * - 'user.roles' => context.roles
 * - 'user.id' => context.userId
 * - 'tenant.id' => context.tenantId
 * - 'module.id' => context.moduleId
 * - 'attributes.<key>' => context.attributes[key]
 * - Direct attribute key => context.attributes[field]
 */
function resolveField(field: string, context: PolicyContext): unknown {
  switch (field) {
    case 'user.roles':
      return context.roles;
    case 'user.id':
      return context.userId;
    case 'tenant.id':
      return context.tenantId;
    case 'module.id':
      return context.moduleId;
    default: {
      // Check attributes with 'attributes.' prefix
      if (field.startsWith('attributes.')) {
        const attrKey = field.slice('attributes.'.length);
        return context.attributes?.[attrKey];
      }
      // Direct lookup in attributes
      return context.attributes?.[field];
    }
  }
}
