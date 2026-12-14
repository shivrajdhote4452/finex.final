enum CoachStatusView { strategy, neutral, budgetTooLow, unavailable }

String formatCoachInr(double? value) {
  if (value == null || !value.isFinite) {
    return 'Unavailable';
  }
  final abs = value.abs();
  final fixed = abs.toStringAsFixed(2);
  final parts = fixed.split('.');
  final intPart = parts[0];
  final decPart = parts[1];
  final formattedInt = _formatIndianNumber(intPart);
  return value < 0 ? '-₹$formattedInt.$decPart' : '₹$formattedInt.$decPart';
}

String _formatIndianNumber(String digits) {
  if (digits.length <= 3) return digits;
  final last3 = digits.substring(digits.length - 3);
  var rest = digits.substring(0, digits.length - 3);
  final chunks = <String>[];
  while (rest.length > 2) {
    chunks.insert(0, rest.substring(rest.length - 2));
    rest = rest.substring(0, rest.length - 2);
  }
  if (rest.isNotEmpty) {
    chunks.insert(0, rest);
  }
  return '${chunks.join(',')},$last3';
}

String formatMaxGain(double? value) {
  if (value == null) return 'Unlimited';
  return formatCoachInr(value);
}

({String text, bool isPositive, bool isNegative}) formatPayoffPnl(double value) {
  final isPositive = value > 0;
  final isNegative = value < 0;
  final base = formatCoachInr(value);
  return (
    text: isPositive ? '+$base' : base,
    isPositive: isPositive,
    isNegative: isNegative,
  );
}

String? validateBudgetInput(String raw) {
  final trimmed = raw.trim();
  final numVal = double.tryParse(trimmed);
  if (trimmed.isEmpty || numVal == null || !numVal.isFinite || numVal <= 0) {
    return 'Enter a positive max-loss budget in INR.';
  }
  if (numVal > 10000000) {
    return 'Max-loss budget cannot exceed ₹1,00,00,000.';
  }
  return null;
}

CoachStatusView mapCoachStatusView(String status) {
  switch (status) {
    case 'OK':
      return CoachStatusView.strategy;
    case 'NEUTRAL_NO_TRADE':
      return CoachStatusView.neutral;
    case 'BUDGET_TOO_LOW':
      return CoachStatusView.budgetTooLow;
    default:
      return CoachStatusView.unavailable;
  }
}
