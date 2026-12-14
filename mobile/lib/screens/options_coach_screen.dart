import 'package:flutter/material.dart';
import '../domain/options_coach.dart';
import '../models/options_coach.dart';
import '../services/api_client.dart';
import '../theme/terminal_theme.dart';

class OptionsCoachScreen extends StatefulWidget {
  final Future<OptionsCoachResponse> Function(OptionsCoachRequest req)? loadPlan;

  const OptionsCoachScreen({super.key, this.loadPlan});

  @override
  State<OptionsCoachScreen> createState() => _OptionsCoachScreenState();
}

class _OptionsCoachScreenState extends State<OptionsCoachScreen> {
  static const List<String> _underlyings = ['NIFTY', 'BANKNIFTY', 'FINNIFTY'];
  static const List<({String value, String label, String help})> _views = [
    (value: 'BULLISH', label: 'Bullish', help: 'Expecting price to rise'),
    (value: 'BEARISH', label: 'Bearish', help: 'Expecting price to fall'),
    (value: 'NEUTRAL', label: 'Neutral', help: 'Range-bound / no directional view'),
  ];
  static const List<({String value, String label, String help})> _risks = [
    (value: 'CONSERVATIVE', label: 'Conservative', help: 'Defined-risk spread'),
    (value: 'MODERATE', label: 'Moderate', help: 'Defined-risk spread'),
    (value: 'AGGRESSIVE', label: 'Aggressive', help: 'Long option'),
  ];

  String _underlying = 'NIFTY';
  String _view = 'BULLISH';
  String _risk = 'MODERATE';
  String _expiryPref = 'NEAREST';
  final TextEditingController _budgetController = TextEditingController(text: '50000');

  bool _isLoading = false;
  String? _error;
  OptionsCoachResponse? _result;

  @override
  void dispose() {
    _budgetController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final validationErr = validateBudgetInput(_budgetController.text);
    if (validationErr != null) {
      setState(() {
        _error = validationErr;
      });
      return;
    }

    setState(() {
      _isLoading = true;
      _error = null;
    });

    final req = OptionsCoachRequest(
      underlying: _underlying,
      view: _view,
      riskAppetite: _risk,
      maxLossBudgetInr: double.parse(_budgetController.text.trim()),
      expiryPreference: _expiryPref,
    );

    try {
      final res = widget.loadPlan != null
          ? await widget.loadPlan!(req)
          : await apiClient.getOptionsCoachPlan(req);
      if (!mounted) return;
      setState(() {
        _result = res;
        _isLoading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.toString();
        _isLoading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final isDark = theme.brightness == Brightness.dark;
    final bg = theme.scaffoldBackgroundColor;
    final surface = theme.cardColor;
    final elevated = isDark ? const Color(0xFF1F242D) : const Color(0xFFF3F4F6);
    final border = theme.dividerColor;
    final textPrimary = theme.textTheme.bodyLarge?.color ?? (isDark ? TerminalColors.textPrimary : Colors.black87);
    final textSecondary = theme.textTheme.bodyMedium?.color ?? (isDark ? const Color(0xFF9CA3AF) : Colors.black54);
    const textMuted = TerminalColors.textMuted;

    final result = _result;
    final statusView = result != null ? mapCoachStatusView(result.status) : null;

    return Scaffold(
      backgroundColor: bg,
      appBar: AppBar(
        backgroundColor: bg,
        title: const Text(
          'OPTIONS COACH',
          style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700, letterSpacing: 0.4),
        ),
      ),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: EdgeInsets.fromLTRB(16, 16, 16, 24 + MediaQuery.of(context).viewInsets.bottom),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Expanded(
                    child: Text(
                      'Deterministic defined-risk strategy explorer. Never places or proposes orders.',
                      style: TextStyle(fontSize: 12, color: textSecondary),
                    ),
                  ),
                  if (result != null) ...[
                    const SizedBox(width: 8),
                    Semantics(
                      label: 'Data source ${result.dataLabel}',
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                        decoration: BoxDecoration(
                          color: elevated,
                          borderRadius: BorderRadius.circular(4),
                          border: Border.all(color: border),
                        ),
                        child: Text(
                          result.dataLabel,
                          style: TextStyle(fontSize: 10, fontWeight: FontWeight.w700, color: textPrimary),
                        ),
                      ),
                    ),
                  ],
                ],
              ),
              const SizedBox(height: 14),
              Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: surface,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: border),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('Underlying', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: textSecondary)),
                    const SizedBox(height: 6),
                    DropdownButtonFormField<String>(
                      initialValue: _underlying,
                      decoration: InputDecoration(
                        isDense: true,
                        border: OutlineInputBorder(borderRadius: BorderRadius.circular(8)),
                      ),
                      items: _underlyings
                          .map((u) => DropdownMenuItem<String>(value: u, child: Text(u)))
                          .toList(),
                      onChanged: (val) {
                        if (val != null) setState(() => _underlying = val);
                      },
                    ),
                    const SizedBox(height: 12),
                    Text('Max-Loss Budget (INR)', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: textSecondary)),
                    const SizedBox(height: 6),
                    TextField(
                      controller: _budgetController,
                      keyboardType: const TextInputType.numberWithOptions(decimal: true),
                      decoration: InputDecoration(
                        isDense: true,
                        hintText: '50000',
                        border: OutlineInputBorder(borderRadius: BorderRadius.circular(8)),
                      ),
                    ),
                    const SizedBox(height: 12),
                    Text('Expiry Preference', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: textSecondary)),
                    const SizedBox(height: 6),
                    DropdownButtonFormField<String>(
                      initialValue: _expiryPref,
                      decoration: InputDecoration(
                        isDense: true,
                        border: OutlineInputBorder(borderRadius: BorderRadius.circular(8)),
                      ),
                      items: const [
                        DropdownMenuItem(value: 'NEAREST', child: Text('Nearest Expiry')),
                        DropdownMenuItem(value: 'NEXT', child: Text('Next Expiry')),
                      ],
                      onChanged: (val) {
                        if (val != null) setState(() => _expiryPref = val);
                      },
                    ),
                    const SizedBox(height: 12),
                    Text('Market View', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: textSecondary)),
                    const SizedBox(height: 6),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: _views.map((v) {
                        final selected = _view == v.value;
                        return ChoiceChip(
                          label: Text('${v.label} (${v.help})'),
                          selected: selected,
                          onSelected: (_) => setState(() => _view = v.value),
                        );
                      }).toList(),
                    ),
                    const SizedBox(height: 12),
                    Text('Risk Appetite', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: textSecondary)),
                    const SizedBox(height: 6),
                    Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      children: _risks.map((r) {
                        final selected = _risk == r.value;
                        return ChoiceChip(
                          label: Text('${r.label} (${r.help})'),
                          selected: selected,
                          onSelected: (_) => setState(() => _risk = r.value),
                        );
                      }).toList(),
                    ),
                    const SizedBox(height: 14),
                    SizedBox(
                      width: double.infinity,
                      child: ElevatedButton(
                        onPressed: _isLoading ? null : _submit,
                        child: Text(_isLoading ? 'Analyzing...' : 'Explore Educational Strategy'),
                      ),
                    ),
                  ],
                ),
              ),
              if (_error != null) ...[
                const SizedBox(height: 12),
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: TerminalColors.negative.withValues(alpha: 0.1),
                    borderRadius: BorderRadius.circular(8),
                    border: Border.all(color: TerminalColors.negative.withValues(alpha: 0.4)),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(_error!, style: TextStyle(fontSize: 12, color: textPrimary)),
                      const SizedBox(height: 8),
                      ElevatedButton(onPressed: _submit, child: const Text('Retry')),
                    ],
                  ),
                ),
              ],
              if (result != null && statusView == CoachStatusView.neutral) ...[
                const SizedBox(height: 14),
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: surface,
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(color: border),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(result.explanation, style: TextStyle(fontSize: 13, color: textPrimary)),
                      if (result.learningSuggestion != null) ...[
                        const SizedBox(height: 6),
                        Text(result.learningSuggestion!, style: const TextStyle(fontSize: 12, color: textMuted)),
                      ],
                    ],
                  ),
                ),
              ],
              if (result != null && statusView == CoachStatusView.budgetTooLow) ...[
                const SizedBox(height: 14),
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: surface,
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(color: border),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('Budget Too Low', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: textPrimary)),
                      const SizedBox(height: 6),
                      Text(result.explanation, style: TextStyle(fontSize: 13, color: textPrimary)),
                      if (result.minimumRequiredInr != null) ...[
                        const SizedBox(height: 6),
                        Text(
                          'Minimum required for 1 lot: ${formatCoachInr(result.minimumRequiredInr)}',
                          style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: textSecondary),
                        ),
                      ],
                    ],
                  ),
                ),
              ],
              if (result != null && statusView == CoachStatusView.unavailable) ...[
                const SizedBox(height: 14),
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: surface,
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(color: border),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(result.explanation, style: TextStyle(fontSize: 13, color: textPrimary)),
                      const SizedBox(height: 8),
                      ElevatedButton(onPressed: _submit, child: const Text('Retry')),
                    ],
                  ),
                ),
              ],
              if (result != null && statusView == CoachStatusView.strategy) ...[
                const SizedBox(height: 14),
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: surface,
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: border),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Wrap(
                        spacing: 10,
                        runSpacing: 4,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          Text(
                            '${result.strategyName} (${result.lots} ${result.lots == 1 ? 'lot' : 'lots'})',
                            style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700, color: textPrimary),
                          ),
                          if (result.spotPrice != null)
                            Text('Spot: ${formatCoachInr(result.spotPrice)}', style: const TextStyle(fontSize: 12, color: textMuted)),
                        ],
                      ),
                      const SizedBox(height: 12),
                      Wrap(
                        spacing: 12,
                        runSpacing: 8,
                        children: [
                          _metricTile('Net Premium / Lot', formatCoachInr(result.netPremiumPerLotInr), elevated, textMuted, textPrimary),
                          _metricTile('Max Loss', formatCoachInr(result.maxLossInr), elevated, textMuted, textPrimary),
                          _metricTile('Max Gain', formatMaxGain(result.maxGainInr), elevated, textMuted, textPrimary),
                          _metricTile(
                            'Breakeven',
                            result.breakevens.isNotEmpty
                                ? result.breakevens.map(formatCoachInr).join(', ')
                                : 'Unavailable',
                            elevated,
                            textMuted,
                            textPrimary,
                          ),
                        ],
                      ),
                      const SizedBox(height: 12),
                      const Text('LEGS', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: textMuted)),
                      const SizedBox(height: 6),
                      for (final leg in result.legs)
                        Padding(
                          padding: const EdgeInsets.only(bottom: 4),
                          child: Text(
                            '${leg.action} ${leg.optionType} ${leg.strike.toStringAsFixed(0)} (${leg.expiry}) • ${formatCoachInr(leg.premium)} • Lot ${leg.lotSize}',
                            style: TextStyle(fontSize: 12, color: textPrimary),
                          ),
                        ),
                      if (result.payoffTable.isNotEmpty) ...[
                        const SizedBox(height: 12),
                        const Text('PAYOFF AT EXPIRY', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: textMuted)),
                        const SizedBox(height: 6),
                        for (final pt in result.payoffTable) ...[
                          Builder(
                            builder: (context) {
                              final pnl = formatPayoffPnl(pt.pnlInr);
                              final moveLabel = pt.movePct > 0 ? '+${pt.movePct.toStringAsFixed(0)}%' : '${pt.movePct.toStringAsFixed(0)}%';
                              return Padding(
                                padding: const EdgeInsets.only(bottom: 4),
                                child: Row(
                                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                  children: [
                                    Text('$moveLabel (${formatCoachInr(pt.underlyingPrice)})', style: TextStyle(fontSize: 12, color: textSecondary)),
                                    Text(
                                      pnl.text,
                                      style: TextStyle(
                                        fontSize: 12,
                                        fontWeight: FontWeight.w600,
                                        color: pnl.isPositive ? TerminalColors.positive : pnl.isNegative ? TerminalColors.negative : textPrimary,
                                      ),
                                    ),
                                  ],
                                ),
                              );
                            },
                          ),
                        ],
                      ],
                      const SizedBox(height: 10),
                      Text(result.explanation, style: TextStyle(fontSize: 12, height: 1.4, color: textSecondary)),
                    ],
                  ),
                ),
              ],
              if (result != null) ...[
                const SizedBox(height: 10),
                Text(result.disclaimer, style: const TextStyle(fontSize: 11, color: textMuted)),
              ],
            ],
          ),
        ),
      ),
    );
  }

  Widget _metricTile(String label, String value, Color bg, Color labelColor, Color valColor) {
    return Container(
      padding: const EdgeInsets.all(8),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(8)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(label, style: TextStyle(fontSize: 10, color: labelColor)),
          const SizedBox(height: 2),
          Text(value, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: valColor)),
        ],
      ),
    );
  }
}
