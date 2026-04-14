/**
 * ============================================================
 * Cyclomatic Complexity Analyzer
 *
 * Measures the number of independent paths through each function.
 * Implements the complexity measurement framework (Chapter 5).
 *
 * Cyclomatic Complexity (McCabe's metric):
 *   CC = E - N + 2P
 *   where E = edges, N = nodes, P = connected components
 *
 * Simplified calculation (per function):
 *   CC = 1 + count(if, else-if, switch case, for, while, catch, ternary, &&, ||)
 * ============================================================
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Get all .js and .jsx source files recursively
 */
function getSourceFiles(dir) {
  let results = [];
  const list = fs.readdirSync(dir);
  list.forEach(file => {
    const filePath = path.join(dir, file);
    const stat = fs.statSync(filePath);
    if (stat && stat.isDirectory()) {
      results = results.concat(getSourceFiles(filePath));
    } else if (filePath.endsWith('.js') || filePath.endsWith('.jsx')) {
      results.push(filePath);
    }
  });
  return results;
}

/**
 * Extract function declarations and their boundaries from source code
 * Returns array of { name, startLine, endLine, content }
 */
function extractFunctions(content, filePath) {
  const lines = content.split('\n');
  const functions = [];
  let braceDepth = 0;
  let functionStart = -1;
  let functionName = '';
  let inFunction = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // Match function declarations: function name( / const name = / const name = ( / export default function
    const funcMatch = trimmed.match(
      /^(?:function|const|async\s+(?:function|\w+\s*=|\()|export\s+(?:default\s+)?function)\s+(\w+)\s*(?:\(|=)/
    );
    const arrowFuncMatch = trimmed.match(/const\s+(\w+)\s*=\s*(?:async\s*)?\(/);
    const methodMatch = trimmed.match(/(?:^|\s)(\w+)\s*\(\s*[^)]*\)\s*(?:\{|=>)/);

    if (funcMatch) {
      functionName = funcMatch[1];
      functionStart = i;
      inFunction = true;
      braceDepth = 0;
    } else if (arrowFuncMatch && !inFunction) {
      functionName = arrowFuncMatch[1];
      functionStart = i;
      inFunction = true;
      braceDepth = 0;
    }

    if (inFunction) {
      // Count braces to track function scope
      for (let char of line) {
        if (char === '{') braceDepth++;
        if (char === '}') braceDepth--;
      }

      // Function ends when braces return to zero
      if (braceDepth === 0 && functionStart !== i) {
        const functionContent = lines.slice(functionStart, i + 1).join('\n');
        functions.push({
          name: functionName || 'anonymous',
          filePath,
          startLine: functionStart + 1,
          endLine: i + 1,
          content: functionContent,
        });
        inFunction = false;
        functionName = '';
      }
    }
  }

  return functions;
}

/**
 * Calculate cyclomatic complexity for a function
 *
 * CC = 1 + count(if, else-if, switch case, for, while, do-while, catch, ternary, &&, ||)
 */
function calculateCyclomaticComplexity(functionContent) {
  let complexity = 1; // Base complexity

  // Count decision points
  // if, else if
  complexity += (functionContent.match(/\bif\s*\(/g) || []).length;
  complexity += (functionContent.match(/\}\s*else\s+if\s*\(/g) || []).length;

  // switch cases (each case is a decision point)
  complexity += (functionContent.match(/\bcase\s+/g) || []).length;

  // loops: for, while,  do-while
  complexity += (functionContent.match(/\bfor\s*\(/g) || []).length;
  complexity += (functionContent.match(/\bwhile\s*\(/g) || []).length;
  complexity += (functionContent.match(/\bdo\s*\{/g) || []).length;

  // Exception handling: catch
  complexity += (functionContent.match(/\bcatch\s*\(/g) || []).length;

  // Ternary operators
  complexity += (functionContent.match(/\?[^:]*:/g) || []).length;

  // Logical operators (outside of complex expressions to avoid double-counting)
  // These increase complexity when used in branching contexts
  complexity += (functionContent.match(/&&/g) || []).length;
  complexity += (functionContent.match(/\|\|/g) || []).length;

  return complexity;
}

/**
 * Classify complexity level based on industry standards
 *
 * NIST/US Federal Standard:
 *   1–10:   Simple, low risk
 *   11–20:  Moderate complexity, normal risk
 *   21–50:  High complexity, significant risk
 *   >50:    Very high complexity, high risk
 */
function classifyComplexity(cc) {
  if (cc <= 10) return { level: 'Simple', risk: 'Low', flagged: false };
  if (cc <= 20) return { level: 'Moderate', risk: 'Normal', flagged: false };
  if (cc <= 50) return { level: 'High', risk: 'Significant', flagged: true };
  return { level: 'Very High', risk: 'High', flagged: true };
}

/**
 * Analyze all functions in a file
 */
function analyzeFile(filePath) {
  const content = fs.readFileSync(filePath, 'utf-8');
  const functions = extractFunctions(content, filePath);

  return functions.map(func => {
    const cc = calculateCyclomaticComplexity(func.content);
    const { level, risk, flagged } = classifyComplexity(cc);

    return {
      filePath: func.filePath,
      functionName: func.name,
      startLine: func.startLine,
      endLine: func.endLine,
      cyclomaticComplexity: cc,
      complexity_level: level,
      complexity_risk: risk,
      flagged,
    };
  });
}

/**
 * Run analysis across all source files
 */
function runComplexityAnalysis() {
  // Support both workspace layouts
  const candidateSrcDirs = [
    path.join(__dirname, 'my-app', 'src'),
    path.join(__dirname, 'src'),
  ];
  const srcDir = candidateSrcDirs.find((dir) => fs.existsSync(dir));

  if (!srcDir) {
    console.error('No src directory found. Checked:');
    candidateSrcDirs.forEach((dir) => console.error(`  - ${dir}`));
    process.exit(1);
  }

  const files = getSourceFiles(srcDir);
  const allFunctions = [];
  let simpleFunctions = 0;
  let moderateFunctions = 0;
  let highComplexityFunctions = 0;
  let flaggedFunctions = 0;

  console.log('=== Cyclomatic Complexity Analysis ===\n');

  files.forEach(file => {
    const functionMetrics = analyzeFile(file);

    functionMetrics.forEach(metric => {
      allFunctions.push(metric);
      console.log(
        `${path.relative(srcDir, metric.filePath)}:${metric.functionName}() ` +
        `CC=${metric.cyclomaticComplexity} [${metric.complexity_level}] ` +
        `(lines ${metric.startLine}-${metric.endLine})` +
        (metric.flagged ? ' ⚠️ FLAGGED' : '')
      );

      if (metric.complexity_level === 'Simple') simpleFunctions++;
      else if (metric.complexity_level === 'Moderate') moderateFunctions++;
      else if (metric.complexity_level === 'High' || metric.complexity_level === 'Very High') {
        highComplexityFunctions++;
      }
      if (metric.flagged) flaggedFunctions++;
    });
  });

  // Print summary
  console.log('\n=== Complexity Summary ===');
  console.log(`Total functions analyzed: ${allFunctions.length}`);
  console.log(`Simple (CC ≤ 10): ${simpleFunctions}`);
  console.log(`Moderate (CC 11–20): ${moderateFunctions}`);
  console.log(`High (CC > 20): ${highComplexityFunctions}`);
  console.log(`Flagged for review (CC > 20): ${flaggedFunctions}`);

  if (allFunctions.length > 0) {
    const avgCC = (
      allFunctions.reduce((sum, f) => sum + f.cyclomaticComplexity, 0) /
      allFunctions.length
    ).toFixed(2);
    console.log(`Average CC: ${avgCC}`);
  }

  // Sort and display highest complexity functions
  console.log('\n=== Top 10 Most Complex Functions ===');
  allFunctions
    .sort((a, b) => b.cyclomaticComplexity - a.cyclomaticComplexity)
    .slice(0, 10)
    .forEach(func => {
      console.log(
        `${func.cyclomaticComplexity.toString().padStart(3)} CC | ` +
        `${path.relative(srcDir, func.filePath)}:${func.functionName}`
      );
    });

  // Export results to JSON for database storage
  const timestamp = new Date().toISOString();
  const reportFilePath = path.join(__dirname, 'complexity-report.json');
  
  const report = {
    timestamp,
    summary: {
      totalFunctions: allFunctions.length,
      simple: simpleFunctions,
      moderate: moderateFunctions,
      high: highComplexityFunctions,
      flagged: flaggedFunctions,
      averageCC: allFunctions.length > 0 ? +(
        allFunctions.reduce((sum, f) => sum + f.cyclomaticComplexity, 0) /
        allFunctions.length
      ).toFixed(2) : 0,
    },
    details: allFunctions,
  };

  fs.writeFileSync(reportFilePath, JSON.stringify(report, null, 2));
  console.log(`\n✅ Report exported to: ${reportFilePath}`);

  return allFunctions;
}

// Execute the analysis
runComplexityAnalysis();
